import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import OverrideForm from '../../components/cr/OverrideForm';
import LoginScreen from '../../components/LoginScreen';
import TimetableGrid from '../../components/TimetableGrid';

jest.mock('../../lib/auth', () => {
  const state = { user: null, loading: false, login: jest.fn() };
  const useAuth = () => state;
  useAuth.__state = state;
  return {
    __esModule: true,
    default: useAuth,
    homeForRole: (role) => (role === 'ADMIN' || role === 'HOD' ? '/admin' : role === 'FACULTY' ? '/faculty/dashboard' : role === 'CR' ? '/cr/dashboard' : '/'),
  };
});
jest.mock('../../api/cr', () => ({ createCROverride: jest.fn() }));
jest.mock('../../utils/ist', () => ({ ...jest.requireActual('../../utils/ist'), istMinutesNow: () => 9 * 60 + 30, todayIsoIST: () => '2026-12-01' }));

const useAuth = require('../../lib/auth').default;
const { createCROverride } = require('../../api/cr');

const wrap = async (ui) => render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>{ui}</SafeAreaProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.__state.user = null;
});

describe('Login redirects (same role routing as the web)', () => {
  it.each([
    ['ADMIN', '/admin'],
    ['HOD', '/admin'],
    ['FACULTY', '/faculty/dashboard'],
    ['CR', '/cr/dashboard'],
  ])('%s → %s after sign-in', async (role, target) => {
    useAuth.__state.login.mockResolvedValue({ user: { role } });
    await wrap(<LoginScreen variant="admin" />);
    await fireEvent.changeText(screen.getByTestId('login-username'), 'someone');
    await fireEvent.changeText(screen.getByTestId('login-password'), 'secret');
    await fireEvent.press(screen.getByTestId('login-submit'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(target));
    expect(useAuth.__state.login).toHaveBeenCalledWith('someone', 'secret');
  });

  it('shows the web validation message when fields are empty', async () => {
    await wrap(<LoginScreen variant="cr" />);
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(screen.getByText('Please provide both username and password.')).toBeTruthy();
  });

  it('shows the server error message on failure', async () => {
    useAuth.__state.login.mockRejectedValue(new Error('Invalid username or password'));
    await wrap(<LoginScreen variant="admin" />);
    await fireEvent.changeText(screen.getByTestId('login-username'), 'x');
    await fireEvent.changeText(screen.getByTestId('login-password'), 'y');
    await fireEvent.press(screen.getByTestId('login-submit'));
    expect(await screen.findByText('Invalid username or password')).toBeTruthy();
  });

  it('redirects an already signed-in user to their home', async () => {
    useAuth.__state.user = { role: 'CR' };
    await wrap(<LoginScreen variant="admin" />);
    expect(screen.getByTestId('redirect')).toHaveTextContent('/cr/dashboard');
  });
});

describe('TimetableGrid', () => {
  const slots = [
    { id: 1, startTime: '09:00', endTime: '10:40', subject: { code: 'CN', name: 'Computer Networks' }, faculty: { name: 'Dr. G. Prasanthi' }, room: '1302' },
    { id: 2, startTime: '12:20', endTime: '12:55', subject: { code: 'LUNCH', name: 'LUNCH', isBreak: true } },
    { id: 3, startTime: '12:55', endTime: '13:45', subject: { code: 'ML' }, faculty: null, isOverride: true },
  ];

  it('renders sessions with faculty, lunch, override badge and the current period (IST)', async () => {
    const onOpen = jest.fn();
    await wrap(<TimetableGrid slots={slots} onOpen={onOpen} isToday />);
    expect(screen.getByText('CN')).toBeTruthy();
    expect(screen.getByText('Dr. G. Prasanthi')).toBeTruthy();
    expect(screen.getByText('Room 1302')).toBeTruthy();
    expect(screen.getByText('LUNCH ')).toBeTruthy();
    expect(screen.getByText('Override')).toBeTruthy();
    expect(screen.getByText('Now')).toBeTruthy(); // 09:30 IST is inside CN
    expect(screen.getByTestId('current-row')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('timetable-cell-09:00'));
    expect(onOpen).toHaveBeenCalledWith(slots[0]);
    await fireEvent.press(screen.getByTestId('timetable-cell-12:20'));
    expect(onOpen).toHaveBeenCalledTimes(1); // lunch is not pressable
  });

  it('does not mark a current period on other days', async () => {
    await wrap(<TimetableGrid slots={slots} onOpen={() => {}} isToday={false} />);
    expect(screen.queryByText('Now')).toBeNull();
  });
});

describe('CR OverrideForm validation', () => {
  it('blocks end-before-start with the web message and does not call the API', async () => {
    const { DateTimePickerAndroid } = require('@react-native-community/datetimepicker');
    await wrap(<OverrideForm subjects={[]} faculty={[]} />);
    // Long-press 09:00 chip sets end time = 09:00 (equal to start)
    await fireEvent(screen.getByLabelText('Start at 09:00'), 'longPress');
    await fireEvent.press(screen.getByTestId('override-submit'));
    expect(await screen.findByText('End time must be later than start time.')).toBeTruthy();
    expect(createCROverride).not.toHaveBeenCalled();
    expect(DateTimePickerAndroid).toBeDefined();
  });

  it('submits a valid override payload including Batch B and room fields', async () => {
    createCROverride.mockResolvedValue({ date: '2026-12-01', startTime: '09:00', endTime: '09:50' });
    const onCreated = jest.fn();
    await wrap(<OverrideForm subjects={[]} faculty={[]} onCreated={onCreated} />);
    await fireEvent.press(screen.getByTestId('override-submit'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(createCROverride).toHaveBeenCalledWith({ date: '2026-12-01', startTime: '09:00', endTime: '09:50', subjectId: null, facultyId: null, batchBFacultyId: null, room: null });
    expect(await screen.findByText('Override created successfully for 2026-12-01 (09:00 – 09:50).')).toBeTruthy();
  });

  it('shows backend errors (e.g. no overlapping slot)', async () => {
    createCROverride.mockRejectedValue(new Error('Override must overlap an existing timetable slot'));
    await wrap(<OverrideForm subjects={[]} faculty={[]} />);
    await fireEvent.press(screen.getByTestId('override-submit'));
    expect(await screen.findByText('Override must overlap an existing timetable slot')).toBeTruthy();
  });
});
