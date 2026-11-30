import { Slot } from 'expo-router';
import RoleGate from '../../components/RoleGate';

export default function CRLayout() {
  return (
    <RoleGate roles={['CR']} loginHref="/cr-login" loadingMessage="Loading your class representative workspace…">
      <Slot />
    </RoleGate>
  );
}
