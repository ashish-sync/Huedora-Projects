import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api.js';
import { MODULE } from '../../shared/labels.js';
import { useAuth } from '../../shared/auth.jsx';
import AdaptiveSelect from '../../components/ui/AdaptiveSelect.jsx';
import OtherAwareSelect from '../../components/ui/OtherAwareSelect.jsx';
import FilePicker from '../../components/ui/FilePicker.jsx';
import DeleteConfirmDialog, { deletionReasonBody } from '../../components/ui/DeleteConfirmDialog.jsx';
import RowActions from '../../components/ui/RowActions.jsx';
import { usePicklistOptions } from '../../shared/usePicklistOptions.js';
import { compressImageFile } from '../../shared/imageCompression.js';

const ROLES_FALLBACK = [
  'HR',
  'Director Finance',
  'CFO',
  'CEO',
  'Legal',
  'Asset Manager',
  'Procurement',
  'Operations',
  'Verifier',
  'Other',
];

const empty = {
  name: '',
  roleLabel: 'HR',
  email: '',
  department: '',
  notes: '',
  signatureType: 'DRAWN',
  typedName: '',
  uploadPreview: '',
};

function bindCanvasDraw(canvas, drawingRef) {
  const ctx = canvas.getContext('2d');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0b1a24';
  ctx.lineWidth = 2.5;

  const point = (e) => {
    const rect = canvas.getBoundingClientRect();
    const src = e.touches ? e.touches[0] : e;
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (src.clientX - rect.left) * scaleX,
      y: (src.clientY - rect.top) * scaleY,
    };
  };

  const start = (e) => {
    drawingRef.current = true;
    const p = point(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    e.preventDefault();
  };
  const move = (e) => {
    if (!drawingRef.current) return;
    const p = point(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    e.preventDefault();
  };
  const end = () => {
    drawingRef.current = false;
  };

  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  window.addEventListener('mouseup', end);
  canvas.addEventListener('touchstart', start, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  canvas.addEventListener('touchend', end);

  return () => {
    canvas.removeEventListener('mousedown', start);
    canvas.removeEventListener('mousemove', move);
    window.removeEventListener('mouseup', end);
    canvas.removeEventListener('touchstart', start);
    canvas.removeEventListener('touchmove', move);
    canvas.removeEventListener('touchend', end);
  };
}

export default function SignatureMasterPage({ embedded = false } = {}) {
  const { can, canDelete: canDeleteFn, isSuperAdmin } = useAuth();
  const canWrite = can('agreements:write');
  const canDelete = typeof canDeleteFn === 'function' ? canDeleteFn() : Boolean(isSuperAdmin?.());
  const [rows, setRows] = useState([]);
  const [roles, setRoles] = useState(ROLES_FALLBACK);
  const { options: roleOptions } = usePicklistOptions('signature.role', ROLES_FALLBACK);
  const roleChoices = roleOptions.length ? roleOptions : roles;
  const [error, setError] = useState('');
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const canvasRef = useRef(null);
  const drawing = useRef(false);

  const load = () => {
    const params = new URLSearchParams({ all: 'true', limit: '200' });
    return api(`/signatures?${params}`)
      .then((r) => setRows(r.data))
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    load();
    api('/signatures/meta/roles')
      .then((r) => {
        if (r.data?.roles?.length) setRoles(r.data.roles);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || form.signatureType !== 'DRAWN') return undefined;
    return bindCanvasDraw(canvas, drawing);
  }, [form.signatureType, editId]);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const resetForm = () => {
    setForm(empty);
    setEditId(null);
    clearCanvas();
  };

  const onUploadFile = (file) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setError('Upload a PNG, JPG, or WebP image');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Signature image must be under 2 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        signatureType: 'UPLOADED',
        uploadPreview: String(reader.result || ''),
      }));
      setError('');
    };
    reader.onerror = () => setError('Could not read the image file');
    compressImageFile(file).then((ready) => reader.readAsDataURL(ready));
  };

  const save = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    setError('');
    setBusy(true);
    try {
      const payload = {
        name: form.name,
        roleLabel: form.roleLabel,
        email: form.email,
        department: form.department,
        notes: form.notes,
        signatureType: form.signatureType,
      };
      if (form.signatureType === 'TYPED') {
        payload.typedName = form.typedName || form.name;
      } else if (form.signatureType === 'UPLOADED') {
        if (!form.uploadPreview?.startsWith('data:image')) {
          throw new Error('Upload a signature image');
        }
        payload.signatureData = form.uploadPreview;
      } else {
        payload.signatureData = canvasRef.current?.toDataURL('image/png');
      }

      if (editId) {
        await api(`/signatures/${editId}`, { method: 'PATCH', body: payload });
      } else {
        await api('/signatures', { method: 'POST', body: payload });
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (row) => {
    setEditId(row._id);
    const type =
      row.signatureType === 'UPLOADED'
        ? 'UPLOADED'
        : row.signatureType === 'TYPED'
          ? 'TYPED'
          : 'DRAWN';
    setForm({
      name: row.name || '',
      roleLabel: row.roleLabel || 'Other',
      email: row.email || '',
      department: row.department || '',
      notes: row.notes || '',
      signatureType: type,
      typedName: row.signatureType === 'TYPED' ? row.signatureData || row.name : row.name,
      uploadPreview: type === 'UPLOADED' ? row.signatureData || '' : '',
    });
    setTimeout(() => {
      if (type === 'DRAWN' && canvasRef.current && row.signatureData?.startsWith('data:image')) {
        const img = new Image();
        img.onload = () => {
          const ctx = canvasRef.current.getContext('2d');
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
          ctx.drawImage(img, 0, 0, canvasRef.current.width, canvasRef.current.height);
        };
        img.src = row.signatureData;
      }
    }, 50);
  };

  const requestRemove = (row) => {
    if (!canDelete || !row?._id) return;
    setDeleteTarget(row);
  };

  const confirmRemove = async (deletionReason) => {
    if (!deleteTarget?._id || !canDelete) return;
    setDeleteBusy(true);
    setError('');
    try {
      await api(`/signatures/${deleteTarget._id}`, {
        method: 'DELETE',
        body: deletionReasonBody(deletionReason),
      });
      if (editId === deleteTarget._id) resetForm();
      setDeleteTarget(null);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className={embedded ? 'page-shell esign-shell esign-shell--embedded' : 'page-shell esign-shell'}>
      {!embedded ? (
      <div className="esign-top">
        <div>
          <p className="eyebrow">
            <Link to="/">{MODULE.HOME}</Link>
            <span className="crumb-sep" aria-hidden="true">/</span>
            <Link to="/document-one">{MODULE.DOCUMENT_HUB}</Link>
            <span className="crumb-sep" aria-hidden="true">/</span>
            <span>{MODULE.DIGITAL_SIGNATURE_MASTER}</span>
          </p>
          <h1>{MODULE.DIGITAL_SIGNATURE_MASTER}</h1>
          <p className="muted esign-sub">
            Save reusable signatures for HR, Director Finance, and other roles. Draw, upload an image, or type a name, then apply when a document needs that sign-off.
          </p>
        </div>
        <div className="row" style={{ gap: 'var(--space-2)', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Link className="btn secondary" to="/document-one/new">
            <Plus size={16} aria-hidden="true" />
            New document
          </Link>
        </div>
      </div>
      ) : null}

      {error && <p className="error">{error}</p>}

      <div className="esign-detail-grid">
        <section className="card">
          <div className="sig-master-grid">
            {rows.map((row) => (
              <article
                key={row._id}
                className={`sig-master-card ${!row.isActive ? 'is-inactive' : ''} ${
                  editId === row._id ? 'is-selected' : ''
                }`}
              >
                <div className="sig-master-card-body">
                  <div className="sig-master-preview sig-master-preview--thumb">
                    {row.signatureType === 'DRAWN' ||
                    row.signatureType === 'UPLOADED' ||
                    row.signatureData?.startsWith('data:image') ? (
                      <img src={row.signatureData} alt={`Signature of ${row.name}`} />
                    ) : (
                      <div className="esign-typed-sig">{row.signatureData || row.name}</div>
                    )}
                  </div>
                  <div className="sig-master-card-head">
                    <div className="sig-master-card-badges">
                      <span className="badge tone-ok">{row.roleLabel}</span>
                      {!row.isActive && <span className="badge">Inactive</span>}
                      <span className="muted mono-sm">
                        {row.signatureType === 'UPLOADED'
                          ? 'Uploaded'
                          : row.signatureType === 'DRAWN'
                            ? 'Drawn'
                            : 'Typed'}
                      </span>
                    </div>
                    <strong>{row.name}</strong>
                    <span className="muted mono-sm">
                      {[row.email, row.department].filter(Boolean).join(' · ') || '-'}
                    </span>
                  </div>
                </div>
                {canWrite && (
                  <div className="row sig-master-card-actions">
                    <RowActions
                      menu
                      subject={row.name}
                      items={[
                        { label: 'Edit', icon: Pencil, onClick: () => startEdit(row) },
                        row.isActive && canDelete && { label: 'Remove', icon: Trash2, danger: true, onClick: () => requestRemove(row) },
                      ]}
                    />
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>

        {canWrite && (
          <form className="card sig-form" onSubmit={save}>
            <h3 className="sig-form__title">{editId ? 'Update signature' : 'Add signature'}</h3>

            <div className="sig-form-grid">
              <div className="field">
                <label htmlFor="sig-person-name">Person name *</label>
                <input
                  id="sig-person-name"
                  className="field-input"
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value, typedName: form.typedName || e.target.value })
                  }
                  placeholder="e.g. Priya Sharma"
                />
              </div>
              <div className="field">
                <label htmlFor="sig-role">Role / designation *</label>
                <OtherAwareSelect
                  id="sig-role"
                  required
                  picklistKey="signature.role"
                  source="signature-master"
                  options={roleChoices}
                  value={form.roleLabel}
                  onChange={(e) => setForm({ ...form, roleLabel: e.target.value })}
                />
              </div>

              <div className="field">
                <label htmlFor="sig-email">Email</label>
                <input
                  id="sig-email"
                  className="field-input"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="sig-department">Department</label>
                <input
                  id="sig-department"
                  className="field-input"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                />
              </div>

              <div className="field">
                <label htmlFor="sig-notes">Notes</label>
                <input
                  id="sig-notes"
                  className="field-input"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional"
                />
              </div>
              <div className="field sig-form-modes-field">
                <span className="sig-form-modes-label">Signature method</span>
                <div className="esign-sign-modes sig-form-modes" role="group" aria-label="Signature method">
                  <button
                    type="button"
                    className={`btn secondary btn-compact ${form.signatureType === 'DRAWN' ? 'is-selected' : ''}`}
                    onClick={() => setForm({ ...form, signatureType: 'DRAWN', uploadPreview: '' })}
                  >
                    Draw
                  </button>
                  <button
                    type="button"
                    className={`btn secondary btn-compact ${form.signatureType === 'UPLOADED' ? 'is-selected' : ''}`}
                    onClick={() => setForm({ ...form, signatureType: 'UPLOADED' })}
                  >
                    Upload
                  </button>
                  <button
                    type="button"
                    className={`btn secondary btn-compact ${form.signatureType === 'TYPED' ? 'is-selected' : ''}`}
                    onClick={() =>
                      setForm({
                        ...form,
                        signatureType: 'TYPED',
                        uploadPreview: '',
                        typedName: form.typedName || form.name,
                      })
                    }
                  >
                    Type
                  </button>
                </div>
              </div>
            </div>

            {form.signatureType === 'TYPED' ? (
              <div className="field">
                <label htmlFor="sig-typed">Typed signature *</label>
                <input
                  id="sig-typed"
                  className="esign-typed-input field-input"
                  required
                  value={form.typedName}
                  onChange={(e) => setForm({ ...form, typedName: e.target.value })}
                  placeholder="Type the signature name"
                />
                {form.typedName ? (
                  <div className="sig-master-preview">
                    <div className="esign-typed-sig">{form.typedName}</div>
                  </div>
                ) : null}
              </div>
            ) : form.signatureType === 'UPLOADED' ? (
              <div className="field">
                <label>Upload signature image *</label>
                <FilePicker
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  onChange={(e) => onUploadFile(e.target.files?.[0])}
                />
                <p className="muted sig-form-hint">PNG, JPG, or WebP. Transparent PNG works best.</p>
                {form.uploadPreview?.startsWith('data:image') ? (
                  <div className="sig-master-preview">
                    <img src={form.uploadPreview} alt="Upload preview" />
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="sig-form-pad">
                <canvas ref={canvasRef} className="esign-canvas sig-form-canvas" width={640} height={180} />
              </div>
            )}

            <div className="sig-form-actions">
              {form.signatureType === 'DRAWN' ? (
                <button className="btn secondary" type="button" onClick={clearCanvas}>
                  Clear pad
                </button>
              ) : null}
              {editId ? (
                <button className="btn secondary" type="button" onClick={resetForm}>
                  Cancel
                </button>
              ) : null}
              <button className="btn" type="submit" disabled={busy}>
                {busy ? 'Saving…' : editId ? 'Save changes' : 'Save signature'}
              </button>
            </div>
          </form>
        )}
      </div>

      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove signature?"
        message={
          deleteTarget
            ? `Remove “${deleteTarget.name || 'this signature'}” from Digital Signature Master?`
            : ''
        }
        confirmLabel="Remove"
        confirmVariant="danger"
        loading={deleteBusy}
        reasonPlaceholder="Why is this being removed?"
        onConfirm={confirmRemove}
        onCancel={() => {
          if (!deleteBusy) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
