/**
 * Home-screen widget (react-native-android-widget): current & next period for the saved class or the
 * signed-in faculty, in the app's paper/saffron theme. Tapping opens the app on that timetable.
 * Widget primitives only (no View/Text). Rendered by the widget task handler and by requestWidgetUpdate.
 */
import { FlexWidget, TextWidget } from 'react-native-android-widget';

const C = {
  paper: '#F4EFE4',
  paperLight: '#FCF9F1',
  ink: '#17253F',
  muted: '#5E6673',
  saffron: '#C65C24',
  saffronDark: '#943C16',
  line: '#D4CBBB',
  success: '#275B48',
};

function Row({ kicker, kickerColor, session, dayLabel }) {
  return (
    <FlexWidget style={{ flexDirection: 'column', width: 'match_parent', paddingVertical: 4 }}>
      <TextWidget text={kicker + (dayLabel ? ` · ${dayLabel}` : '')} style={{ fontSize: 10, color: kickerColor, fontWeight: '800', letterSpacing: 0.12 }} />
      {session ? (
        <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
          <TextWidget
            text={`${session.title}  ${session.startTime}–${session.endTime}`}
            style={{ fontSize: 17, color: C.ink, fontWeight: '700', fontFamily: 'serif' }}
            maxLines={1}
            truncate="END"
          />
          <TextWidget text={[session.room, session.subtitle].filter(Boolean).join(' · ') || ' '} style={{ fontSize: 12, color: C.muted }} maxLines={1} truncate="END" />
        </FlexWidget>
      ) : (
        <TextWidget text="—" style={{ fontSize: 15, color: C.muted }} />
      )}
    </FlexWidget>
  );
}

/**
 * props: { label, link, current, next, nextDayLabel, empty }
 */
export default function NowNextWidget({ label, link, current, next, nextDayLabel, empty }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: link || 'griettimetable://' }}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'column',
        backgroundColor: C.paperLight,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: C.line,
        padding: 12,
      }}
    >
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', alignItems: 'center', marginBottom: 4 }}>
        <FlexWidget style={{ backgroundColor: C.saffron, paddingHorizontal: 5, paddingVertical: 2, marginRight: 8 }}>
          <TextWidget text="TT" style={{ fontSize: 10, color: '#FFFFFF', fontWeight: '800' }} />
        </FlexWidget>
        <TextWidget text={label || 'GRIET Timetable'} style={{ fontSize: 12, color: C.saffronDark, fontWeight: '800' }} maxLines={1} truncate="END" />
      </FlexWidget>
      {empty ? (
        <TextWidget text={empty} style={{ fontSize: 13, color: C.muted, marginTop: 6 }} maxLines={3} />
      ) : (
        <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
          <Row kicker={current?.isBreak ? 'BREAK NOW' : 'NOW'} kickerColor={C.success} session={current} />
          <FlexWidget style={{ height: 1, width: 'match_parent', backgroundColor: C.line }} />
          <Row kicker="NEXT" kickerColor={C.saffronDark} session={next} dayLabel={nextDayLabel} />
        </FlexWidget>
      )}
    </FlexWidget>
  );
}
