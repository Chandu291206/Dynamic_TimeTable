/** Port of pages/DesignerPage.jsx — /admin/designer?classId=… (web: /admin/designer/:classId). */
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import TimetableDesigner from '../../admin/TimetableDesigner';
import { ConsoleHeader, TagText, consoleStyles } from '../../components/Console';
import { Badge, Button, PaperBackground } from '../../components/ui';
import useAuth from '../../lib/auth';

export default function DesignerPage() {
  const { classId } = useLocalSearchParams();
  const { user, logout } = useAuth();

  const handleSignOut = async () => {
    await logout();
    router.replace('/admin-login');
  };

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground opacity={0.13} />
      <ScrollView contentContainerStyle={consoleStyles.page} testID="designer-page">
        <ConsoleHeader
          kicker="Interactive Timetable Suite"
          title="Timetable Designer"
          tag={
            <>
              <TagText>Signed in as:</TagText>
              <TagText bold>{user?.username || 'Administrator'}</TagText>
              <Badge kind="role">{user?.role === 'HOD' ? 'HOD' : 'Superadmin'}</Badge>
            </>
          }
        >
          <Button mini variant="secondary" title="← Admin Console" onPress={() => router.navigate('/admin')} />
          <Button mini title="Sign out" onPress={handleSignOut} />
        </ConsoleHeader>
        <TimetableDesigner key={classId || 'none'} classId={classId} />
      </ScrollView>
    </View>
  );
}
