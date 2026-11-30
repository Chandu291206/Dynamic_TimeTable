import { Slot } from 'expo-router';
import RoleGate from '../../components/RoleGate';

export default function FacultyLayout() {
  return (
    <RoleGate roles={['FACULTY']} loginHref="/faculty-login" loadingMessage="Loading your faculty timetable…">
      <Slot />
    </RoleGate>
  );
}
