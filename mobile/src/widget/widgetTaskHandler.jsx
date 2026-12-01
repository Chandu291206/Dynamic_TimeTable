/**
 * Headless widget task handler (runs even when the app is closed): periodic updates (30 min) and
 * add/resize re-render from the stored snapshot. Clicks use OPEN_URI and are handled natively.
 */
import NowNextWidget from './NowNextWidget';
import { WIDGET_NAME, loadWidgetSnapshot, widgetPropsFromSnapshot } from './widgetData';

export async function widgetTaskHandler(props) {
  if (props.widgetInfo?.widgetName !== WIDGET_NAME) return;
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      const snapshot = await loadWidgetSnapshot();
      props.renderWidget(<NowNextWidget {...widgetPropsFromSnapshot(snapshot)} />);
      break;
    }
    default:
      break;
  }
}
