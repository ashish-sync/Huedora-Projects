import { useEffect, useState } from 'react';
import { registerUploadEditor } from './uploadEditorBridge.js';

/** Sits next to the app and shows the crop and rotate window when a file is picked. */
export default function UploadEditorHost() {
  const [job, setJob] = useState(null);

  useEffect(
    () =>
      registerUploadEditor(async (files) => {
        // If the editor can't load (e.g. the connection dropped), the files are used as they are
        const { default: Editor } = await import('./UploadEditor.jsx');
        return new Promise((resolve) => {
          setJob({
            Editor,
            files,
            onDone: (result) => {
              setJob(null);
              resolve(result);
            },
          });
        });
      }),
    [],
  );

  return job ? <job.Editor files={job.files} onDone={job.onDone} /> : null;
}
