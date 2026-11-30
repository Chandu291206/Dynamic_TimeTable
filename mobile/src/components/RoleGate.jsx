/**
 * Guard for role route groups — mirrors the web pages' auth effects:
 *  - not signed in → that area's login screen
 *  - signed in with another role → that role's home
 */
import { Redirect } from 'expo-router';
import useAuth, { homeForRole } from '../lib/auth';
import { ScheduleState } from './ui';
import { View } from 'react-native';

export default function RoleGate({ roles, loginHref, loadingMessage = 'Verifying administrative credentials…', children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <View style={{ padding: 20 }}>
        <ScheduleState variant="loading" message={loadingMessage} />
      </View>
    );
  }
  if (!user) return <Redirect href={loginHref} />;
  if (!roles.includes(user.role)) return <Redirect href={homeForRole(user.role)} />;
  return children;
}
