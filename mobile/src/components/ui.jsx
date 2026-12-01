/**
 * UI primitives mirroring the web's CSS building blocks (App.css):
 * .kicker, .button (+ --secondary/--admin/--danger/--danger-outline/--mini), .text-button, .text-input,
 * .field-label, .form-error-alert, .form-success-alert, .badge-count, .override-badge, .today-badge,
 * .elective-tag-badge, .role-tag, .status-pill, .schedule-state, .loading-rule, background paper grid.
 */
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';
import { colors, fonts, fontSizes, shadows, weights } from '../theme';

/* ---------- Typography ---------- */

export function Kicker({ children, admin = false, style }) {
  return <Text style={[styles.kicker, admin && { color: colors.indigo }, style]}>{children}</Text>;
}

export function Display({ children, size = fontSizes.h2, style, ...rest }) {
  return (
    <Text
      style={[styles.display, { fontSize: size, lineHeight: Math.round(size * 1.02), letterSpacing: size * -0.045 }, style]}
      {...rest}
    >
      {children}
    </Text>
  );
}

export function Muted({ children, style, ...rest }) {
  return (
    <Text style={[styles.muted, style]} {...rest}>
      {children}
    </Text>
  );
}

export function FieldLabel({ children, hint, style }) {
  return (
    <Text style={[styles.fieldLabel, style]}>
      {children}
      {hint ? <Text style={styles.fieldHint}> {hint}</Text> : null}
    </Text>
  );
}

/* ---------- Buttons ---------- */

const BUTTON_VARIANTS = {
  primary: { bg: colors.saffron, border: colors.saffronDark, text: colors.white, pressed: colors.saffronDark },
  secondary: { bg: colors.secondaryBg, border: colors.secondaryBorder, text: colors.ink, pressed: colors.secondaryPressed },
  admin: { bg: colors.indigo, border: colors.indigoDark, text: colors.white, pressed: colors.indigoPressed },
  danger: { bg: colors.danger, border: colors.dangerDark, text: colors.white, pressed: colors.dangerPressed },
  dangerOutline: { bg: 'transparent', border: colors.danger, text: colors.danger, pressed: colors.errorAlertBg },
  success: { bg: colors.success, border: colors.successDark, text: colors.white, pressed: '#1e4738' },
};

export function Button({
  title,
  children,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  mini = false,
  style,
  textStyle,
  accessibilityLabel,
  testID,
}) {
  const v = BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary;
  const isDisabled = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || (typeof title === 'string' ? title : undefined)}
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        mini && styles.buttonMini,
        { backgroundColor: v.bg, borderColor: v.border },
        pressed && !isDisabled && { backgroundColor: v.pressed, transform: [{ translateY: -1 }] },
        isDisabled && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={variant === 'secondary' ? colors.ink : colors.white} style={{ marginRight: 8 }} /> : null}
      {children || (
        <Text style={[styles.buttonText, mini && styles.buttonMiniText, { color: isDisabled ? colors.white : v.text }, textStyle]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function TextButton({ title, onPress, danger = false, disabled = false, style, testID }) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={({ pressed }) => [{ opacity: pressed || disabled ? 0.6 : 1 }, style]}
    >
      <Text style={[styles.textButton, danger && { color: colors.danger }]}>{title}</Text>
    </Pressable>
  );
}

/* ---------- Inputs ---------- */

export function TextField({ label, hint, error, style, inputStyle, multiline, ...rest }) {
  return (
    <View style={[styles.formGroup, style]}>
      {label ? <FieldLabel hint={hint}>{label}</FieldLabel> : null}
      <TextInput
        placeholderTextColor="#9c9483"
        style={[styles.textInput, multiline && styles.textArea, error && { borderColor: colors.danger }, inputStyle]}
        multiline={multiline}
        {...rest}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

/* ---------- Alerts ---------- */

export function Alert({ type = 'error', children, style, testID }) {
  const isError = type === 'error';
  const isWarning = type === 'warning';
  const palette = isError
    ? { bg: colors.errorAlertBg, border: colors.errorAlertBorder, accent: colors.danger, icon: '⚠' }
    : isWarning
      ? { bg: colors.warningAlertBg, border: colors.warningAlertBorder, accent: colors.warningText, icon: '⚠' }
      : { bg: colors.successAlertBg, border: colors.successAlertBorder, accent: colors.success, icon: '✓' };
  return (
    <View
      testID={testID}
      accessibilityRole={isError ? 'alert' : 'text'}
      style={[styles.alert, { backgroundColor: palette.bg, borderColor: palette.border, borderLeftColor: palette.accent }, style]}
    >
      <Text style={[styles.alertIcon, { color: palette.accent }]}>{palette.icon}</Text>
      {typeof children === 'string' ? <Text style={[styles.alertText, { color: palette.accent }]}>{children}</Text> : <View style={{ flex: 1 }}>{children}</View>}
    </View>
  );
}

/* ---------- Badges ---------- */

export function Badge({ children, kind = 'count', style, testID }) {
  const k = BADGES[kind] || BADGES.count;
  return (
    <View style={[styles.badge, k.box, style]} testID={testID}>
      <Text style={[styles.badgeText, k.text]}>{children}</Text>
    </View>
  );
}

const BADGES = {
  count: { box: { backgroundColor: colors.badgeCountBg, borderColor: colors.badgeCountBorder }, text: { color: colors.saffronDark, fontSize: 11.8 } },
  override: { box: { backgroundColor: colors.overrideBg, borderColor: colors.overrideBorder }, text: { color: colors.overrideText } },
  today: { box: { backgroundColor: colors.success, borderColor: colors.success }, text: { color: colors.white, fontSize: 10.9 } },
  now: { box: { backgroundColor: colors.saffron, borderColor: colors.saffron }, text: { color: colors.white } },
  elective: { box: { backgroundColor: colors.electiveBg, borderColor: colors.electiveBorder, borderRadius: 3 }, text: { color: colors.electiveText } },
  role: { box: { backgroundColor: colors.roleTagBg, borderColor: colors.roleTagBorder }, text: { color: colors.indigo, fontSize: 11.5 } },
  shortform: { box: { backgroundColor: colors.shortformBg, borderColor: colors.shortformBorder, borderRadius: 3 }, text: { color: colors.shortformText, fontFamily: fonts.mono } },
  lab: { box: { backgroundColor: colors.labBadge, borderColor: colors.labBadge }, text: { color: colors.white } },
  danger: { box: { backgroundColor: colors.clash, borderColor: colors.clash, borderRadius: 3 }, text: { color: colors.white } },
  success: { box: { backgroundColor: colors.activePillBg, borderColor: colors.activePillBorder, borderRadius: 3 }, text: { color: colors.activePillText } },
  warning: { box: { backgroundColor: colors.warningAlertBg, borderColor: colors.kpiAmber, borderRadius: 3 }, text: { color: colors.warningText } },
  primary: { box: { backgroundColor: colors.roleTagBg, borderColor: colors.roleTagBorder, borderRadius: 3 }, text: { color: colors.indigo } },
  activePill: { box: { backgroundColor: colors.activePillBg, borderColor: colors.activePillBorder, borderRadius: 999 }, text: { color: colors.activePillText } },
  inactivePill: { box: { backgroundColor: colors.inactivePillBg, borderColor: colors.inactivePillBorder, borderRadius: 999 }, text: { color: colors.inactivePillText } },
};

/* ---------- Layout ---------- */

/** The 39px paper grid drawn behind .home/.timetable-page/.admin-dashboard-page. */
export function PaperBackground({ opacity = 0.2 }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="grid" width="39" height="39" patternUnits="userSpaceOnUse">
            <Line x1="0" y1="0" x2="39" y2="0" stroke="#c9baa3" strokeOpacity={opacity} strokeWidth="1" />
            <Line x1="0" y1="0" x2="0" y2="39" stroke="#c9baa3" strokeOpacity={opacity} strokeWidth="1" />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={colors.paper} />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#grid)" />
      </Svg>
    </View>
  );
}

export function Card({ children, style, accent, testID }) {
  return (
    <View testID={testID} style={[styles.card, accent && { borderTopWidth: 4, borderTopColor: accent }, style]}>
      {children}
    </View>
  );
}

/** .loading-rule: saffron bar with stacked offset blocks, animated left/right. */
export function LoadingRule() {
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = withRepeat(withTiming(16, { duration: 1100 }), -1, true);
  }, [x]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={[{ width: 56, height: 36 }, anim]} accessibilityElementsHidden>
      <View style={{ position: 'absolute', left: 0, top: 0, width: 56, height: 7, backgroundColor: colors.saffron }} />
      <View style={{ position: 'absolute', left: 16, top: 12, width: 56, height: 7, backgroundColor: colors.indigo }} />
      <View style={{ position: 'absolute', left: 32, top: 24, width: 56, height: 7, backgroundColor: '#d2c4ae' }} />
    </Animated.View>
  );
}

/** .schedule-state (+ --error / --loading / --empty). */
export function ScheduleState({ variant = 'info', kicker, title, message, children, icon, testID }) {
  if (variant === 'loading') {
    return (
      <View testID={testID} accessibilityRole="progressbar" style={[styles.state, styles.stateLoading]}>
        <LoadingRule />
        <Text style={[styles.stateText, { flex: 1, marginLeft: 24 }]}>{message}</Text>
      </View>
    );
  }
  return (
    <View testID={testID} style={[styles.state, variant === 'error' && { borderTopColor: colors.danger }]}>
      {icon ? <Text style={styles.stateIcon}>{icon}</Text> : null}
      {kicker ? <Kicker style={{ marginBottom: 4 }}>{kicker}</Kicker> : null}
      {title ? <Display size={32} style={{ marginBottom: 12 }}>{title}</Display> : null}
      {message ? <Text style={styles.stateText}>{message}</Text> : null}
      {children ? <View style={{ marginTop: 18, gap: 10 }}>{children}</View> : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  kicker: {
    marginBottom: 12,
    color: colors.saffronDark,
    fontSize: fontSizes.sm - 0.3,
    fontWeight: weights.heavy,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
  },
  display: { color: colors.ink, fontFamily: fonts.display, fontWeight: weights.bold },
  muted: { color: colors.muted, fontSize: fontSizes.base, lineHeight: 22 },
  fieldLabel: { marginBottom: 8, color: colors.ink, fontSize: fontSizes.label, fontWeight: weights.heavy, letterSpacing: 0.6 },
  fieldHint: { color: colors.muted, fontWeight: weights.semibold, letterSpacing: 0 },
  fieldError: { marginTop: 6, color: colors.danger, fontSize: fontSizes.label, fontWeight: weights.bold },
  button: {
    minHeight: 49,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderRadius: 0,
  },
  buttonMini: { minHeight: 34, paddingVertical: 6, paddingHorizontal: 10 },
  buttonText: { fontSize: 14.4, fontWeight: weights.heavy, textAlign: 'center' },
  buttonMiniText: { fontSize: 12 },
  buttonDisabled: { backgroundColor: colors.disabled, borderColor: colors.disabled },
  textButton: {
    color: colors.saffronDark,
    fontSize: fontSizes.label,
    fontWeight: weights.heavy,
    textDecorationLine: 'underline',
  },
  formGroup: { marginBottom: 16 },
  textInput: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.inputBorderAlt,
    borderRadius: 0,
    color: colors.ink,
    backgroundColor: colors.inputBg,
    fontSize: 15,
  },
  textArea: { minHeight: 140, textAlignVertical: 'top', fontFamily: fonts.mono, fontSize: 12.5 },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderLeftWidth: 4,
  },
  alertIcon: { fontSize: 15, fontWeight: weights.heavy },
  alertText: { flex: 1, fontSize: fontSizes.base, fontWeight: weights.bold, lineHeight: 20 },
  badge: { alignSelf: 'flex-start', paddingVertical: 3, paddingHorizontal: 7, borderWidth: 1 },
  badgeText: { fontSize: 9.9, fontWeight: weights.heavy, letterSpacing: 0.8, textTransform: 'uppercase' },
  card: {
    padding: 20,
    backgroundColor: colors.paperLight,
    borderWidth: 1,
    borderColor: colors.panelBorder,
    ...shadows.medium,
  },
  state: {
    marginVertical: 32,
    padding: 26,
    borderTopWidth: 5,
    borderTopColor: colors.indigo,
    backgroundColor: colors.paperLight,
    ...shadows.state,
  },
  stateLoading: { flexDirection: 'row', alignItems: 'center', minHeight: 155 },
  stateText: { color: colors.muted, fontSize: 15, lineHeight: 25 },
  stateIcon: { fontSize: 34, marginBottom: 10 },
});
