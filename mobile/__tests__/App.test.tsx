import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import App from '../App';

const mockStorage = new Map<string, string>();

jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-linking', () => ({
  createURL: jest.fn(() => 'pdautoflow://oauth'),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  parse: jest.fn((url: string) => ({
    queryParams: url.includes('authenticated=1') ? { authenticated: '1' } : {},
  })),
}));
jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
  removeItem: jest.fn(async (key: string) => { mockStorage.delete(key); }),
}));

const profileResponse = {
  authenticated: true,
  user: {
    id: 'google:123',
    provider: 'google',
    displayName: 'เทพอุ้ม',
    email: 'user@example.com',
  },
};

function mockFetchProfile() {
  return jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => profileResponse,
  } as Response);
}

describe('Mobile OAuth login and Profile Screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStorage.clear();
    jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValue({
      type: 'success',
      url: 'pdautoflow://oauth?authenticated=1',
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders Google and Facebook login buttons', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Facebook' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'จดจำบัญชีของฉัน' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'สลับเป็นโหมดสว่าง' })).toBeTruthy();
  });

  it('toggles Remember Me and persists the preference', async () => {
    render(<App />);
    const remember = screen.getByRole('checkbox', { name: 'จดจำบัญชีของฉัน' });
    expect(remember.props.accessibilityState.checked).toBe(true);

    fireEvent.press(remember);

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'จดจำบัญชีของฉัน' }).props.accessibilityState.checked).toBe(false));
    expect(mockStorage.get('@pd-flow/remember-me')).toBe('false');
  });

  it('switches to light mode and keeps the login controls available', () => {
    render(<App />);

    fireEvent.press(screen.getByRole('button', { name: 'สลับเป็นโหมดสว่าง' }));

    expect(screen.getByRole('button', { name: 'สลับเป็นโหมดมืด' })).toBeTruthy();
    expect(mockStorage.get('@pd-flow/theme')).toBe('light');
    expect(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' })).toBeTruthy();
  });

  it('restores a remembered account after the app starts again', async () => {
    mockStorage.set('@pd-flow/remember-me', 'true');
    mockStorage.set('@pd-flow/remembered-profile', JSON.stringify(profileResponse.user));
    mockFetchProfile();

    render(<App />);

    expect(await screen.findByText('โปรไฟล์ผู้ใช้')).toBeTruthy();
    expect(screen.getByText('เทพอุ้ม')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ออกจากระบบ' })).toBeTruthy();
  });

  it('loads and renders the user Profile Screen after OAuth succeeds', async () => {
    const fetchMock = mockFetchProfile();
    render(<App />);

    fireEvent.press(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8787/api/me',
      { credentials: 'include' },
    ));
    expect(await screen.findByText('โปรไฟล์ผู้ใช้')).toBeTruthy();
    expect(screen.getByText('เทพอุ้ม')).toBeTruthy();
    expect(screen.getByText('user@example.com')).toBeTruthy();
    expect(screen.getByText('เชื่อมต่อผ่าน Google')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ออกจากระบบ' })).toBeTruthy();
  });

  it('shows a network error and retry button when profile loading fails', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new TypeError('Network request failed'));
    render(<App />);

    fireEvent.press(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' }));

    expect(await screen.findByText('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ลองเข้าสู่ระบบอีกครั้ง' })).toBeTruthy();
  });

  it('shows an expired-session error when the API returns 401', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ authenticated: false, user: null }),
    } as Response);
    render(<App />);

    fireEvent.press(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Facebook' }));

    expect(await screen.findByText('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'กลับไปเข้าสู่ระบบ' })).toBeTruthy();
  });

  it('returns to login after logout', async () => {
    const fetchMock = mockFetchProfile();
    render(<App />);
    fireEvent.press(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' }));
    expect(await screen.findByText('โปรไฟล์ผู้ใช้')).toBeTruthy();

    fetchMock.mockResolvedValueOnce({ ok: true, status: 204 } as Response);
    fireEvent.press(screen.getByRole('button', { name: 'ออกจากระบบ' }));

    await waitFor(() => expect(screen.getByText('ออกจากระบบแล้ว')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' })).toBeTruthy();
    expect(fetchMock).toHaveBeenLastCalledWith(
      'http://localhost:8787/auth/logout',
      { method: 'POST', credentials: 'include' },
    );
  });

  it('returns to login with an error when logout cannot reach the backend', async () => {
    const fetchMock = mockFetchProfile();
    render(<App />);
    fireEvent.press(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' }));
    expect(await screen.findByText('โปรไฟล์ผู้ใช้')).toBeTruthy();

    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    fireEvent.press(screen.getByRole('button', { name: 'ออกจากระบบ' }));

    expect(await screen.findByText('ออกจากระบบไม่สำเร็จ เนื่องจากเชื่อมต่อเซิร์ฟเวอร์ไม่ได้')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' })).toBeTruthy();
  });
});
