/** Port of pages/AdminDashboard.jsx — header + 7 management tabs (tab kept in the URL: /admin?tab=slots). */
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import AccountsManagement from '../../admin/AccountsManagement';
import ClassManagement from '../../admin/ClassManagement';
import FacultyManagement from '../../admin/FacultyManagement';
import SlotManagement from '../../admin/SlotManagement';
import SubjectManagement from '../../admin/SubjectManagement';
import TimetableDesigner from '../../admin/TimetableDesigner';
import TimetableLogs from '../../admin/TimetableLogs';
import { ConsoleHeader, NavTabs, TagText, consoleStyles } from '../../components/Console';
import { Badge, Button, PaperBackground } from '../../components/ui';
import useAuth from '../../lib/auth';

export const ADMIN_TABS = [
  { id: 'faculty', label: 'Faculty Directory', icon: '👥' },
  { id: 'subjects', label: 'Subjects', icon: '📚' },
  { id: 'classes', label: 'Classes', icon: '🏛' },
  { id: 'slots', label: 'Timetable Slots', icon: '⏱' },
  { id: 'logs', label: 'Timetable Logs', icon: '📋' },
  { id: 'crs', label: 'Manage Accounts', icon: '🎓' },
  { id: 'designer', label: 'Timetable Designer', icon: '🎨' },
];

export default function AdminDashboard() {
  const { tab } = useLocalSearchParams();
  const activeTab = ADMIN_TABS.some((t) => t.id === tab) ? tab : 'faculty';
  const { user, logout } = useAuth();

  const handleSignOut = async () => {
    await logout();
    router.replace('/admin-login');
  };

  return (
    <View style={{ flex: 1 }}>
      <PaperBackground opacity={0.13} />
      <ScrollView testID="admin-console" contentContainerStyle={consoleStyles.page} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
        <ConsoleHeader
          kicker="System Administration"
          title="Administrator Console"
          tag={
            <>
              <TagText>Signed in as:</TagText>
              <TagText bold>{user?.username || 'Administrator'}</TagText>
              <Badge kind="role">{user?.role === 'HOD' ? 'HOD' : 'Superadmin'}</Badge>
            </>
          }
        >
          <Button mini variant="primary" title="● Live Monitor ↗" onPress={() => router.push('/admin/live-monitor')} testID="open-live-monitor" />
          <Button mini variant="secondary" title="Public Timetables ↗" onPress={() => router.push('/')} />
          <Button mini title="Sign out" onPress={handleSignOut} testID="admin-sign-out" />
        </ConsoleHeader>

        <NavTabs tabs={ADMIN_TABS} value={activeTab} onChange={(id) => router.setParams({ tab: id })} testIDPrefix="admin-tab" />

        {activeTab === 'faculty' ? <FacultyManagement /> : null}
        {activeTab === 'subjects' ? <SubjectManagement /> : null}
        {activeTab === 'classes' ? <ClassManagement /> : null}
        {activeTab === 'slots' ? <SlotManagement /> : null}
        {activeTab === 'logs' ? <TimetableLogs /> : null}
        {activeTab === 'crs' ? <AccountsManagement /> : null}
        {activeTab === 'designer' ? <TimetableDesigner embedded /> : null}
      </ScrollView>
    </View>
  );
}
