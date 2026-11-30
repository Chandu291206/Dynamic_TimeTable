/**
 * Port of pages/CRLogin.jsx and pages/AdminLogin.jsx (one component, two copy variants).
 * The web's "Faculty Login" navbar link opens the admin login page, so the faculty variant reuses the
 * admin copy verbatim (see NOTES.md). All variants call the same unified POST /auth/login and then
 * redirect by role exactly like the web.
 */
import { Redirect, router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import useAuth, { homeForRole } from '../lib/auth';
import { colors, fonts, shadows, weights } from '../theme';
import { Alert, Button, Kicker, PaperBackground, TextField } from './ui';

const COPY = {
  cr: {
    kicker: 'Class Representative',
    title: 'Sign in to your class workspace',
    desc: 'Authorized class representatives can create date-specific timetable overrides and review upcoming schedule modifications.',
    userLabel: 'Username',
    userPlaceholder: 'e.g. cr1',
    submit: 'Sign in to workspace →',
    submitting: 'Signing in…',
    required: 'Please provide both username and password.',
    failed: 'Login failed. Please check your credentials.',
    hint: 'Are you an administrator? ',
    hintLink: 'Admin sign-in',
    hintHref: '/admin-login',
  },
  admin: {
    kicker: 'System Administration',
    title: 'Sign in to Administrator Portal',
    desc: 'Manage faculty directories, course subjects, academic classes, timetable slots, and Class Representative accounts.',
    userLabel: 'Administrator Username',
    userPlaceholder: 'e.g. admin',
    submit: 'Access Administrator Console →',
    submitting: 'Verifying credentials…',
    required: 'Username and password are required.',
    failed: 'Administrator sign-in failed. Check credentials.',
    hint: 'Looking for Class Representative workspace? ',
    hintLink: 'CR sign-in',
    hintHref: '/cr-login',
    admin: true,
  },
};
COPY.faculty = COPY.admin;

export default function LoginScreen({ variant = 'cr' }) {
  const copy = COPY[variant];
  const { user, login, loading: authLoading } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const passwordRef = useRef(null);

  if (!authLoading && user) return <Redirect href={homeForRole(user.role)} />;

  const handleSubmit = async () => {
    if (!username.trim() || !password) {
      setError(copy.required);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const session = await login(username.trim(), password);
      router.replace(homeForRole(session?.user?.role));
    } catch (err) {
      setError(err.message || copy.failed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" testID={`login-${variant}`}>
        <PaperBackground opacity={0.16} />
        <View style={[styles.card, copy.admin && { borderTopColor: colors.indigo }]}>
          <Pressable accessibilityRole="link" onPress={() => router.navigate('/')}>
            <Text style={styles.backLink}>← All classes</Text>
          </Pressable>
          <Kicker admin={copy.admin}>{copy.kicker}</Kicker>
          <Text style={styles.h1} accessibilityRole="header">
            {copy.title}
          </Text>
          <Text style={styles.desc}>{copy.desc}</Text>

          {error ? (
            <Alert type="error" testID="login-error">
              {error}
            </Alert>
          ) : null}

          <TextField
            testID="login-username"
            label={copy.userLabel}
            value={username}
            onChangeText={setUsername}
            placeholder={copy.userPlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            editable={!submitting}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <TextField
            testID="login-password"
            ref={passwordRef}
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            editable={!submitting}
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
          />
          <Button
            testID="login-submit"
            variant={copy.admin ? 'admin' : 'primary'}
            title={submitting ? copy.submitting : copy.submit}
            onPress={handleSubmit}
            disabled={submitting}
            style={{ minHeight: 50, marginTop: 6 }}
          />

          <View style={styles.footerHint}>
            <Text style={styles.hintText}>
              {copy.hint}
              <Text style={styles.hintLink} onPress={() => router.replace(copy.hintHref)} accessibilityRole="link">
                {copy.hintLink}
              </Text>
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', paddingVertical: 40, paddingHorizontal: 20 },
  card: {
    padding: 32,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    borderTopWidth: 6,
    borderTopColor: colors.saffron,
    backgroundColor: colors.paperLight,
    ...shadows.placeholder,
    marginRight: 12,
  },
  backLink: { marginBottom: 28, color: colors.saffronDark, fontSize: 13.3, fontWeight: weights.heavy },
  h1: { marginTop: 2, marginBottom: 16, color: colors.ink, fontFamily: fonts.display, fontSize: 33.6, fontWeight: weights.bold, letterSpacing: -1.8, lineHeight: 34 },
  desc: { marginBottom: 32, color: colors.muted, fontSize: 15.2, lineHeight: 24.3 },
  footerHint: { marginTop: 32, paddingTop: 24, borderTopWidth: 1, borderTopColor: colors.line },
  hintText: { color: colors.muted, fontSize: 13.1, lineHeight: 21 },
  hintLink: { color: colors.saffronDark, fontWeight: weights.bold, textDecorationLine: 'underline' },
});
