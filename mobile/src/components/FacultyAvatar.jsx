/**
 * Port of components/FacultyAvatar.jsx using expo-image (disk-cached, so avatars show offline once seen).
 * Same URL rules: faculty.id → /api/faculty/:id/image; else external URL via /api/faculty-image-proxy;
 * else initials. Sizes match .faculty-avatar--small/medium/large/cell (phone breakpoint values).
 */
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { apiUrl } from '../api/client';
import { colors, fonts, weights } from '../theme';
import { initials } from '../utils/timetable';

const SIZES = {
  small: { box: 28, font: 10.4 },
  medium: { box: 52, font: 16.8 },
  large: { box: 68, font: 16 },
  xlarge: { box: 100, font: 23 },
};

export function facultyImageUri(faculty) {
  if (faculty?.id) return apiUrl(`/api/faculty/${faculty.id}/image`);
  const rawUrl = faculty?.imageSourceUrl || faculty?.imageUrl;
  if (rawUrl) {
    if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
      return apiUrl(`/api/faculty-image-proxy?url=${encodeURIComponent(rawUrl)}`);
    }
    return apiUrl(rawUrl);
  }
  return null;
}

export default function FacultyAvatar({ faculty, size = 'small', style }) {
  const uri = facultyImageUri(faculty);
  const [failedUri, setFailedUri] = useState(null);
  const imgError = failedUri === uri;

  const isCell = size === 'cell';
  const dim = SIZES[size] || SIZES.small;
  const boxStyle = isCell ? styles.cell : { width: dim.box, height: dim.box, borderRadius: dim.box / 2, borderWidth: 1, borderColor: colors.avatarBorder };

  if (uri && !imgError) {
    return (
      <Image
        source={{ uri }}
        style={[styles.base, boxStyle, style]}
        contentFit="cover"
        contentPosition={{ top: '16%', left: '50%' }}
        cachePolicy="disk"
        recyclingKey={uri}
        transition={120}
        onError={() => setFailedUri(uri)}
        accessibilityLabel={faculty?.name ? `${faculty.name} avatar` : undefined}
      />
    );
  }

  return (
    <View style={[styles.base, boxStyle, isCell ? styles.cellInitials : null, style]} accessibilityElementsHidden>
      <Text
        style={[
          styles.initials,
          isCell ? { fontFamily: fonts.display, fontSize: 19.2, letterSpacing: 0.8 } : { fontSize: dim.font },
        ]}
      >
        {initials(faculty?.name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.avatarBg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  cell: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 0, backgroundColor: colors.avatarCellBg },
  cellInitials: { experimental_backgroundImage: 'linear-gradient(135deg, #dcd1be 0%, #ebe4d5 100%)' },
  initials: { color: colors.ink, fontWeight: weights.heavy },
});
