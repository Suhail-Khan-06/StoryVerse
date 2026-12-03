import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { resolveMediaUrl } from '@/services/config';
import { colors, radii } from '@/theme/tokens';

interface PosterImageProps {
  path: string;
  /** Text alternative; pass null when the image is decorative next to a visible title. */
  alt: string | null;
  aspectRatio: number;
  style?: StyleProp<ViewStyle>;
  priority?: 'low' | 'normal' | 'high';
  radius?: number;
}

export function PosterImage({ path, alt, aspectRatio, style, priority = 'normal', radius = radii.sm }: PosterImageProps) {
  const uri = resolveMediaUrl(path);
  return (
    <View style={[styles.frame, { aspectRatio, borderRadius: radius }, style]}>
      {uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={180}
          priority={priority}
          cachePolicy="memory-disk"
          accessible={alt !== null}
          accessibilityLabel={alt ?? undefined}
          alt={alt ?? ''}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%', backgroundColor: colors.surface, overflow: 'hidden' },
});
