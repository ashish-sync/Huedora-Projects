import { Outlet } from 'react-router-dom';

export default function CommunicationsLayout() {
  return (
    <div className="communications-hub">
      <Outlet />
    </div>
  );
}
