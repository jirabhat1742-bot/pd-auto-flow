import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import App from '../App';

jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-linking', () => ({
  createURL: jest.fn(() => 'pdautoflow://oauth'),
  addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  parse: jest.fn((url: string) => ({ queryParams: url.includes('authenticated=1') ? { authenticated: '1' } : {} })),
}));
jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn(),
}));

describe('Mobile OAuth login screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValue({
      type: 'success',
      url: 'pdautoflow://oauth?authenticated=1',
    });
  });

  it('renders Google and Facebook login buttons', () => {
    render(<App />);

    expect(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Facebook' })).toBeTruthy();
  });

  it('opens the Google OAuth API and shows success after a mocked callback', async () => {
    render(<App />);
    fireEvent.press(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Google' }));

    await waitFor(() => expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
      'http://localhost:8787/auth/google?returnTo=pdautoflow%3A%2F%2Foauth',
      'pdautoflow://oauth',
    ));
    expect(await screen.findByText('เข้าสู่ระบบสำเร็จแล้ว')).toBeTruthy();
  });

  it('opens the Facebook OAuth API for the Facebook button', async () => {
    render(<App />);
    fireEvent.press(screen.getByRole('button', { name: 'เข้าสู่ระบบด้วย Facebook' }));

    await waitFor(() => expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
      'http://localhost:8787/auth/facebook?returnTo=pdautoflow%3A%2F%2Foauth',
      'pdautoflow://oauth',
    ));
  });
});
