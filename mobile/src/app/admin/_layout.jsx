import { Slot } from 'expo-router';
import RoleGate from '../../components/RoleGate';

export default function AdminLayout() {
  return (
    <RoleGate roles={['ADMIN', 'HOD']} loginHref="/admin-login">
      <Slot />
    </RoleGate>
  );
}
