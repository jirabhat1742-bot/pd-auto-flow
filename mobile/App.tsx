import { StatusBar } from 'expo-status-bar';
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
type AuthState = 'idle' | 'loading' | 'success' | 'error';

export default function App() {
  const [state, setState] = useState<AuthState>('idle');
  const [provider, setProvider] = useState<Provider | null>(null);
  const [message, setMessage] = useState('เลือกวิธีเข้าสู่ระบบเพื่อเริ่มใช้งาน');
  const redirectUri = useMemo(() => Linking.createURL('oauth'), []);

  useEffect(() => {
    const handleDeepLink = ({ url }: { url: string }) => {
      const parsed = Linking.parse(url);
      if (parsed.queryParams?.authenticated === '1') {
        setState('success');
        setMessage('เข้าสู่ระบบสำเร็จแล้ว');
      } else if (parsed.queryParams?.error) {
        setState('error');
        setMessage('เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      }
    };

    const subscription = Linking.addEventListener('url', handleDeepLink);
    return () => subscription.remove();
  }, []);

  const login = useCallback(async (selectedProvider: Provider) => {
    setProvider(selectedProvider);
    setState('loading');
    setMessage(`กำลังเชื่อมต่อ ${selectedProvider === 'google' ? 'Google' : 'Facebook'}...`);

    const authUrl = `${API_URL}/auth/${selectedProvider}?returnTo=${encodeURIComponent(redirectUri)}`;
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

    if (result.type === 'success' && result.url) {
      const parsed = Linking.parse(result.url);
      if (parsed.queryParams?.authenticated === '1') {
        setState('success');
        setMessage('เข้าสู่ระบบสำเร็จแล้ว');
        return;
      }
    }

    if (result.type === 'cancel' || result.type === 'dismiss') {
      setState('idle');
      setMessage('ยกเลิกการเข้าสู่ระบบแล้ว');
    } else if (state !== 'success') {
      setState('error');
      setMessage('ไม่สามารถยืนยันการเข้าสู่ระบบได้');
    }
  }, [redirectUri, state]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={styles.gridOverlay} />
      <View style={styles.container}>
        <View style={styles.brandBlock}>
          <Text style={styles.brandMark}>⚡</Text>
          <Text style={styles.brand}>PD <Text style={styles.brandAccent}>FLOW</Text></Text>
          <Text style={styles.kicker}>CONTENT COMMAND CENTER</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.eyebrow}>WELCOME BACK</Text>
          <Text style={styles.title}>เข้าสู่ระบบ</Text>
          <Text style={styles.subtitle}>จัดการคอนเทนต์ของคุณได้จากทุกอุปกรณ์</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="เข้าสู่ระบบด้วย Google"
            disabled={state === 'loading'}
            onPress={() => login('google')}
            style={({ pressed }) => [styles.oauthButton, pressed && styles.pressed, state === 'loading' && styles.disabled]}
          >
            <Text style={styles.googleIcon}>G</Text>
            <Text style={styles.buttonText}>เข้าสู่ระบบด้วย Google</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="เข้าสู่ระบบด้วย Facebook"
            disabled={state === 'loading'}
            onPress={() => login('facebook')}
            style={({ pressed }) => [styles.oauthButton, styles.facebookButton, pressed && styles.pressed, state === 'loading' && styles.disabled]}
          >
            <Text style={styles.facebookIcon}>f</Text>
            <Text style={styles.buttonText}>เข้าสู่ระบบด้วย Facebook</Text>
          </Pressable>

          <View style={styles.statusRow} accessibilityLiveRegion="polite">
            {state === 'loading' && <ActivityIndicator color="#22d3ee" size="small" />}
            <Text style={[styles.statusText, state === 'error' && styles.errorText, state === 'success' && styles.successText]}>
              {provider && state === 'loading' ? `${message}` : message}
            </Text>
          </View>
        </View>

        <Text style={styles.footer}>การเข้าสู่ระบบปลอดภัยด้วย OAuth 2.0</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#03040d' },
  container: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  gridOverlay: { ...StyleSheet.absoluteFillObject, opacity: 0.12, borderWidth: 1, borderColor: '#22d3ee' },
  brandBlock: { alignItems: 'center', marginBottom: 30 },
  brandMark: { color: '#22d3ee', fontSize: 32, marginBottom: 4 },
  brand: { color: '#f5f7ff', fontSize: 28, fontWeight: '900', letterSpacing: 2 },
  brandAccent: { color: '#22d3ee' },
  kicker: { color: '#929db8', fontSize: 10, letterSpacing: 3, marginTop: 8 },
  card: { backgroundColor: '#0e1329', borderColor: '#2b2f66', borderRadius: 22, borderWidth: 1, padding: 22, shadowColor: '#22d3ee', shadowOpacity: 0.18, shadowRadius: 24, elevation: 8 },
  eyebrow: { color: '#22d3ee', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  title: { color: '#f5f7ff', fontSize: 30, fontWeight: '800', marginTop: 8 },
  subtitle: { color: '#aab4cc', fontSize: 14, lineHeight: 21, marginBottom: 24, marginTop: 8 },
  oauthButton: { alignItems: 'center', backgroundColor: '#f5f7ff', borderRadius: 12, flexDirection: 'row', justifyContent: 'center', minHeight: 52, paddingHorizontal: 16, marginTop: 12 },
  facebookButton: { backgroundColor: '#1877f2' },
  pressed: { opacity: 0.78, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.55 },
  googleIcon: { color: '#4285f4', fontSize: 20, fontWeight: '900', marginRight: 10 },
  facebookIcon: { color: '#fff', fontSize: 25, fontWeight: '900', marginRight: 10 },
  buttonText: { color: '#111528', fontSize: 15, fontWeight: '800' },
  statusRow: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'center', minHeight: 44, marginTop: 14 },
  statusText: { color: '#929db8', fontSize: 12, textAlign: 'center' },
  errorText: { color: '#f87171' },
  successText: { color: '#34d399' },
  footer: { color: '#66708c', fontSize: 11, marginTop: 22, textAlign: 'center' },
});
