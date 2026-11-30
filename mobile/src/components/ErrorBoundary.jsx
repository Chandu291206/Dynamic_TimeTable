/** Port of components/ErrorBoundary.jsx — "Reload Page" re-mounts the tree instead of window.location.reload(). */
import { router } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { colors } from '../theme';
import { Button, Display, Kicker, Muted } from './ui';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, resetKey: 0 };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an unhandled error:', error, errorInfo);
  }

  handleReset = () => this.setState((s) => ({ hasError: false, error: null, resetKey: s.resetKey + 1 }));

  render() {
    if (this.state.hasError) {
      return (
        <ScrollView contentContainerStyle={{ padding: 20, backgroundColor: colors.paper, flexGrow: 1 }}>
          <View style={{ marginTop: 48, padding: 26, borderTopWidth: 5, borderTopColor: colors.danger, backgroundColor: colors.paperLight }}>
            <Kicker>Application Error</Kicker>
            <Display size={28} style={{ color: colors.danger }}>Something went wrong rendering this page.</Display>
            <Muted style={{ marginTop: 12, color: '#555e6d' }}>{this.state.error?.message || 'An unexpected rendering error occurred.'}</Muted>
            <View style={{ marginTop: 24, gap: 12 }}>
              <Button title="Reload Page" onPress={this.handleReset} />
              <Button
                variant="secondary"
                title="Go to Home"
                onPress={() => {
                  this.handleReset();
                  router.replace('/');
                }}
              />
            </View>
          </View>
        </ScrollView>
      );
    }
    return <React.Fragment key={this.state.resetKey}>{this.props.children}</React.Fragment>;
  }
}
