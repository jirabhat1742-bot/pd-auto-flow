import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

WebBrowser.maybeCompleteAuthSession();

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8787';

type Provider = 'google' | 'facebook';
type AuthState = 'idle' | 'loading' | 'profile' | 'success' | 'error';
type ErrorKind = 'network' | 'expired' | 'oauth' | null;
type Theme = 'light' | 'dark';

const REMEMBER_ME_KEY = '@pd-flow/remember-me';
const PROFILE_KEY = '@pd-flow/remembered-profile';
const THEME_KEY = '@pd-flow/theme';

type UserProfile = {
  id: string;
  provider: Provider;
  displayName: string;
  email?: string;
  avatar?: string;
};

async function fetchProfile(): Promise<UserProfile> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/me`, { credentials: 'include' });
  } catch {
    throw new Error('network');
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error('expired');
  }
  if (!response.ok) {
    throw new Error('oauth');
  }

  const data = await response.json() as { authenticated?: boolean; user?: UserProfile | null };
  if (!data.authenticated || !data.user) {
    throw new Error('expired');
  }
  return data.user;
}

export default function App() {
  const [state, setState] = useState<AuthState>('idle');
  const [provider, setProvider] = useState<Provider | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [errorKind, setErrorKind] = useState<ErrorKind>(null);
  const [message, setMessage] = useState('เลือกวิธีเข้าสู่ระบบเพื่อเริ่มใช้งาน');
  const [rememberMe, setRememberMe] = useState(true);
  const [theme, setTheme] = useState<Theme>('dark');
  const redirectUri = useMemo(() => Linking.createURL('oauth'), []);

  useEffect(() => {
    let cancelled = false;
    const restore = async () => {
      const [rememberValue, profileValue, themeValue] = await Promise.all([
        AsyncStorage.getItem(REMEMBER_ME_KEY),
        AsyncStorage.getItem(PROFILE_KEY),
        AsyncStorage.getItem(THEME_KEY),
      ]);
      if (cancelled) return;
      const shouldRemember = rememberValue !== 'false';
      if (!shouldRemember) setRememberMe(false);
      if (themeValue === 'light') {
        setTheme(themeValue);
      }
      if (shouldRemember && profileValue) {
        try {
          const user = await fetchProfile();
          if (!cancelled) {
            setProfile(user);
            setProvider(user.provider);
            setState('success');
            setMessage('ยินดีต้อนรับกลับมา');
          }
        } catch (error) {
          if (error instanceof Error && error.message === 'expired') {
            await AsyncStorage.removeItem(PROFILE_KEY);
          }
        }
      }
    };
    void restore();
    return () => { cancelled = true; };
  }, []);

  const loadProfile = useCallback(async () => {
    setState('profile');
    setMessage('กำลังโหลดโปรไฟล์...');
    try {
      const user = await fetchProfile();
      setProfile(user);
      if (rememberMe) {
        await AsyncStorage.setItem(REMEMBER_ME_KEY, 'true');
        await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(user));
      } else {
        await AsyncStorage.setItem(REMEMBER_ME_KEY, 'false');
        await AsyncStorage.removeItem(PROFILE_KEY);
      }
      setErrorKind(null);
      setState('success');
      setMessage('เข้าสู่ระบบสำเร็จแล้ว');
    } catch (error) {
      const kind = error instanceof Error && error.message === 'network' ? 'network'
        : error instanceof Error && error.message === 'expired' ? 'expired' : 'oauth';
      setErrorKind(kind);
      setState('error');
      setMessage(kind === 'network'
        ? 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต'
        : kind === 'expired'
          ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'
          : 'ไม่สามารถโหลดข้อมูลผู้ใช้ได้ กรุณาลองใหม่');
    }
  }, [rememberMe]);

  const handleAuthCallback = useCallback(async (url: string) => {
    const parsed = Linking.parse(url);
    if (parsed.queryParams?.authenticated === '1') {
      await loadProfile();
    } else if (parsed.queryParams?.error) {
      setErrorKind('oauth');
      setState('error');
      setMessage('เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    }
  }, [loadProfile]);

  useEffect(() => {
    const handleDeepLink = ({ url }: { url: string }) => {
      void handleAuthCallback(url);
    };
    const subscription = Linking.addEventListener('url', handleDeepLink);
    return () => subscription.remove();
  }, [handleAuthCallback]);

  const login = useCallback(async (selectedProvider: Provider) => {
    setProvider(selectedProvider);
    setProfile(null);
    setErrorKind(null);
    setState('loading');
    setMessage(`กำลังเชื่อมต่อ ${selectedProvider === 'google' ? 'Google' : 'Facebook'}...`);

    try {
      const authUrl = `${API_URL}/auth/${selectedProvider}?returnTo=${encodeURIComponent(redirectUri)}`;
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

      if (result.type === 'success' && result.url) {
        await handleAuthCallback(result.url);
        return;
      }
      if (result.type === 'cancel' || result.type === 'dismiss') {
        setState('idle');
        setMessage('ยกเลิกการเข้าสู่ระบบแล้ว');
        return;
      }
      setErrorKind('oauth');
      setState('error');
      setMessage('ไม่สามารถยืนยันการเข้าสู่ระบบได้');
    } catch {
      setErrorKind('network');
      setState('error');
      setMessage('เชื่อมต่อ OAuth ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต');
    }
  }, [handleAuthCallback, redirectUri]);

  const logout = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/auth/logout`, { method: 'POST', credentials: 'include' });
      if (response.status === 401 || response.status === 403) {
        throw new Error('expired');
      }
      if (!response.ok) {
        throw new Error('oauth');
      }
      setErrorKind(null);
      setState('idle');
      setMessage('ออกจากระบบแล้ว');
    } catch (error) {
      const kind = error instanceof Error && error.message === 'expired' ? 'expired' : 'network';
      setErrorKind(kind);
      setState('error');
      setMessage(kind === 'expired'
        ? 'เซสชันหมดอายุ ระบบนำคุณกลับหน้าเข้าสู่ระบบแล้ว'
        : 'ออกจากระบบไม่สำเร็จ เนื่องจากเชื่อมต่อเซิร์ฟเวอร์ไม่ได้');
    } finally {
      setProfile(null);
      setProvider(null);
      await AsyncStorage.removeItem(PROFILE_KEY);
    }
  }, []);

  const toggleRememberMe = useCallback(() => {
    setRememberMe((current) => {
      const next = !current;
      void AsyncStorage.setItem(REMEMBER_ME_KEY, String(next));
      if (!next) void AsyncStorage.removeItem(PROFILE_KEY);
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === 'dark' ? 'light' : 'dark';
      void AsyncStorage.setItem(THEME_KEY, next);
      return next;
    });
  }, []);

  const isDark = theme === 'dark';

  return (
    <SafeAreaView style={[styles.safeArea, isDark ? styles.darkSafeArea : styles.lightSafeArea]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.gridOverlay} />
      <View style={styles.container}>
        <View style={styles.brandBlock}>
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>PF</Text></View>
          <Text style={[styles.brand, !isDark && styles.lightText]}>PD <Text style={styles.brandAccent}>FLOW</Text></Text>
          <Text style={[styles.kicker, !isDark && styles.lightMutedText]}>CONTENT COMMAND CENTER</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={isDark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'} onPress={toggleTheme} style={styles.themeButton}>
            <Text style={styles.themeButtonText}>{isDark ? 'โหมดสว่าง' : 'โหมดมืด'}</Text>
          </Pressable>
        </View>

        {state === 'success' && profile ? (
          <ProfileScreen profile={profile} onLogout={logout} light={!isDark} />
        ) : (
          <View style={[styles.card, !isDark && styles.lightCard]}>
            <View style={styles.cardTopline}><View style={styles.onlineDot} /><Text style={styles.cardToplineText}>พร้อมใช้งาน</Text></View>
            <Text style={styles.eyebrow}>WELCOME BACK</Text>
            <Text style={[styles.title, !isDark && styles.lightText]}>เข้าสู่ระบบ</Text>
            <Text style={[styles.subtitle, !isDark && styles.lightMutedText]}>เริ่มสร้างและจัดการคอนเทนต์ของคุณได้ในที่เดียว</Text>
            <StatusPanel state={state} message={message} errorKind={errorKind} light={!isDark} onRetry={() => provider && void login(provider)} />
            <Pressable accessibilityRole="button" accessibilityLabel="เข้าสู่ระบบด้วย Google" disabled={state === 'loading' || state === 'profile'} onPress={() => void login('google')} style={({ pressed }) => [styles.oauthButton, pressed && styles.pressed, (state === 'loading' || state === 'profile') && styles.disabled]}>
              <Text style={styles.googleIcon}>G</Text><Text style={styles.buttonText}>เข้าสู่ระบบด้วย Google</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="เข้าสู่ระบบด้วย Facebook" disabled={state === 'loading' || state === 'profile'} onPress={() => void login('facebook')} style={({ pressed }) => [styles.oauthButton, styles.facebookButton, pressed && styles.pressed, (state === 'loading' || state === 'profile') && styles.disabled]}>
              <Text style={styles.facebookIcon}>f</Text><Text style={styles.facebookButtonText}>เข้าสู่ระบบด้วย Facebook</Text>
            </Pressable>
            <Pressable accessibilityRole="checkbox" accessibilityLabel="จดจำบัญชีของฉัน" accessibilityState={{ checked: rememberMe }} onPress={toggleRememberMe} style={styles.rememberRow}>
              <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}><Text style={styles.checkboxMark}>{rememberMe ? '✓' : ''}</Text></View>
              <Text style={[styles.rememberText, !isDark && styles.lightMutedText]}>จดจำบัญชีของฉัน</Text>
            </Pressable>
          </View>
        )}
        <Text style={[styles.footer, !isDark && styles.lightMutedText]}>เข้าสู่ระบบอย่างปลอดภัยด้วย OAuth 2.0</Text>
      </View>
    </SafeAreaView>
  );
}

function StatusPanel({ state, message, errorKind, light, onRetry }: {
  state: AuthState;
  message: string;
  errorKind: ErrorKind | null;
  light: boolean;
  onRetry: () => void;
}) {
  const busy = state === 'loading' || state === 'profile';
  const isError = state === 'error';
  const title = state === 'loading' ? 'กำลังเชื่อมต่อ OAuth'
    : state === 'profile' ? 'กำลังโหลดโปรไฟล์'
      : isError ? 'ดำเนินการไม่สำเร็จ' : 'สถานะระบบ';

  return (
    <View style={[styles.statusPanel, isError && styles.statusPanelError, light && styles.lightStatusPanel]}>
      <View style={[styles.statusIndicator, isError && styles.statusIndicatorError]} />
      <View style={styles.statusContent}>
        <Text style={[styles.statusHeading, light && styles.lightText]}>{title}</Text>
        <Text accessibilityLiveRegion="polite" style={[styles.statusMessage, light && styles.lightMutedText, isError && styles.errorText]}>{message}</Text>
        {busy && <ActivityIndicator color="#22d3ee" size="small" style={styles.panelLoader} />}
        {isError && <Pressable accessibilityRole="button" accessibilityLabel="ลองเข้าสู่ระบบอีกครั้ง" onPress={onRetry} style={styles.retryButton}><Text style={styles.retryText}>{errorKind === 'expired' ? 'กลับไปเข้าสู่ระบบ' : 'ลองใหม่อีกครั้ง'}</Text></Pressable>}
      </View>
    </View>
  );
}

function ProfileScreen({ profile, onLogout, light }: { profile: UserProfile; onLogout: () => void; light: boolean }) {
  return (
    <View style={[styles.card, light && styles.lightCard]}>
      <Text style={styles.eyebrow}>PROFILE // ONLINE</Text>
      <Text style={[styles.title, light && styles.lightText]}>โปรไฟล์ผู้ใช้</Text>
      <View style={styles.avatar}><Text style={styles.avatarText}>{profile.displayName.charAt(0).toUpperCase()}</Text></View>
      <Text style={[styles.profileName, light && styles.lightText]}>{profile.displayName}</Text>
      <Text style={[styles.profileEmail, light && styles.lightMutedText]}>{profile.email ?? 'ไม่พบอีเมลจากผู้ให้บริการ'}</Text>
      <View style={styles.providerBadge}><Text style={styles.providerText}>เชื่อมต่อผ่าน {profile.provider === 'google' ? 'Google' : 'Facebook'}</Text></View>
      <Pressable accessibilityRole="button" accessibilityLabel="ออกจากระบบ" onPress={() => void onLogout()} style={styles.logoutButton}><Text style={styles.logoutText}>ออกจากระบบ</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#070a13' },
  darkSafeArea: { backgroundColor: '#070a13' },
  lightSafeArea: { backgroundColor: '#f4f7fb' },
  container: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  gridOverlay: { ...StyleSheet.absoluteFillObject, opacity: 0.08, borderWidth: 1, borderColor: '#8b5cf6' },
  brandBlock: { alignItems: 'center', marginBottom: 28 },
  brandMark: { alignItems: 'center', backgroundColor: '#17112e', borderColor: '#8b5cf6', borderRadius: 16, borderWidth: 1, height: 54, justifyContent: 'center', marginBottom: 12, width: 54 },
  brandMarkText: { color: '#c4b5fd', fontSize: 18, fontWeight: '900', letterSpacing: 1 },
  brand: { color: '#f8fafc', fontSize: 27, fontWeight: '900', letterSpacing: 2 },
  brandAccent: { color: '#a78bfa' },
  kicker: { color: '#8390aa', fontSize: 10, letterSpacing: 2.5, marginTop: 8 },
  themeButton: { alignSelf: 'center', borderColor: '#64748b', borderRadius: 99, borderWidth: 1, marginTop: 14, paddingHorizontal: 12, paddingVertical: 6 },
  themeButtonText: { color: '#a78bfa', fontSize: 11, fontWeight: '700' },
  card: { backgroundColor: '#111827', borderColor: '#273449', borderRadius: 24, borderWidth: 1, padding: 22, shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 20, elevation: 7 },
  lightCard: { backgroundColor: '#ffffff', borderColor: '#d7deea', shadowColor: '#94a3b8', shadowOpacity: 0.18 },
  lightText: { color: '#172033' },
  lightMutedText: { color: '#52627a' },
  cardTopline: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: '#10251f', borderRadius: 99, flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 6, marginBottom: 22 },
  onlineDot: { backgroundColor: '#34d399', borderRadius: 4, height: 8, marginRight: 7, width: 8 },
  cardToplineText: { color: '#86efac', fontSize: 11, fontWeight: '700' },
  eyebrow: { color: '#a78bfa', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  title: { color: '#f8fafc', fontSize: 30, fontWeight: '800', marginTop: 8 },
  subtitle: { color: '#aab4c7', fontSize: 14, lineHeight: 21, marginBottom: 22, marginTop: 8 },
  oauthButton: { alignItems: 'center', backgroundColor: '#f8fafc', borderRadius: 12, flexDirection: 'row', justifyContent: 'center', minHeight: 52, paddingHorizontal: 16, marginTop: 12 },
  facebookButton: { backgroundColor: '#2563eb' },
  pressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.55 },
  googleIcon: { color: '#4285f4', fontSize: 20, fontWeight: '900', marginRight: 10 },
  facebookIcon: { color: '#fff', fontSize: 25, fontWeight: '900', marginRight: 10 },
  buttonText: { color: '#111827', fontSize: 15, fontWeight: '800' },
  facebookButtonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  rememberRow: { alignItems: 'center', flexDirection: 'row', marginTop: 18, minHeight: 32 },
  checkbox: { alignItems: 'center', borderColor: '#64748b', borderRadius: 5, borderWidth: 1, height: 20, justifyContent: 'center', marginRight: 9, width: 20 },
  checkboxChecked: { backgroundColor: '#7c3aed', borderColor: '#7c3aed' },
  checkboxMark: { color: '#fff', fontSize: 13, fontWeight: '900' },
  rememberText: { color: '#aab4c7', fontSize: 13 },
  statusPanel: { alignItems: 'flex-start', backgroundColor: '#0c1628', borderColor: '#24405a', borderRadius: 14, borderWidth: 1, flexDirection: 'row', marginTop: 4, minHeight: 74, padding: 12 },
  lightStatusPanel: { backgroundColor: '#f3f6fb', borderColor: '#d7deea' },
  statusPanelError: { backgroundColor: '#28171e', borderColor: '#713044' },
  statusIndicator: { backgroundColor: '#22d3ee', borderRadius: 5, height: 10, marginRight: 10, marginTop: 4, width: 10 },
  statusIndicatorError: { backgroundColor: '#f87171' },
  statusContent: { flex: 1 },
  statusHeading: { color: '#f8fafc', fontSize: 12, fontWeight: '800' },
  statusMessage: { color: '#9fb0c8', fontSize: 12, lineHeight: 18, marginTop: 2 },
  panelLoader: { alignSelf: 'flex-start', marginTop: 7 },
  loader: { marginTop: 14 },
  statusText: { color: '#8390aa', fontSize: 12, textAlign: 'center', marginTop: 14 },
  errorText: { color: '#fca5a5' },
  successText: { color: '#86efac' },
  retryButton: { alignItems: 'center', borderColor: '#a78bfa', borderRadius: 10, borderWidth: 1, marginTop: 16, padding: 12 },
  retryText: { color: '#c4b5fd', fontWeight: '800' },
  avatar: { alignItems: 'center', alignSelf: 'center', backgroundColor: '#7c3aed', borderRadius: 44, height: 88, justifyContent: 'center', marginTop: 24, width: 88 },
  avatarText: { color: '#fff', fontSize: 36, fontWeight: '900' },
  profileName: { color: '#f8fafc', fontSize: 24, fontWeight: '800', marginTop: 16, textAlign: 'center' },
  profileEmail: { color: '#aab4c7', fontSize: 14, marginTop: 6, textAlign: 'center' },
  providerBadge: { alignSelf: 'center', backgroundColor: '#10251f', borderRadius: 99, marginTop: 16, paddingHorizontal: 12, paddingVertical: 7 },
  providerText: { color: '#86efac', fontSize: 12, fontWeight: '700' },
  logoutButton: { alignItems: 'center', borderColor: '#f87171', borderRadius: 12, borderWidth: 1, marginTop: 28, minHeight: 48, justifyContent: 'center' },
  logoutText: { color: '#fca5a5', fontSize: 15, fontWeight: '800' },
  footer: { color: '#69758d', fontSize: 11, marginTop: 22, textAlign: 'center' },
});
