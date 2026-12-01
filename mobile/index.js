// App entry: the Android widget task handler must be registered before Expo Router boots.
import { registerWidgetTaskHandler } from 'react-native-android-widget';
import { widgetTaskHandler } from './src/widget/widgetTaskHandler';

registerWidgetTaskHandler(widgetTaskHandler);

// eslint-disable-next-line import/first
import 'expo-router/entry';
