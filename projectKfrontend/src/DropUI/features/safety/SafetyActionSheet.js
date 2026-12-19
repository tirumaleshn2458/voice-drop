import React, {
  forwardRef,
  memo,
  useCallback,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { StyleSheet } from 'react-native';
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';

import { RIcon } from '../../components/RIcon';
import { RText } from '../../components/RText';
import { RTouch } from '../../components/RTouch';
import { RView } from '../../components/RView';
import { ReportReasonSheet } from './ReportReasonSheet';
import { useTheme } from '../../../customStyles/main';
import { buildSettingsTheme } from '../../../screens/settings/themeTokens';

export const SAFETY_ACTION_SHEET_STEPS = Object.freeze({
  OPTIONS: 'options',
  REPORT: 'report',
  MUTE_CONFIRM: 'mute_confirm',
  BLOCK_CONFIRM: 'block_confirm',
  DELETE_CONFIRM: 'delete_confirm',
  SUCCESS: 'success',
});

const getDefaultSuccessState = (appName) => ({
  title: 'Report submitted',
  subtitle: `Thanks for helping keep ${appName} safe.`,
  iconName: 'shield-check',
  iconColor: 'stateActive',
  showBlockOption: false,
});

const resolveDefaultReason = ({ reportDefaultReason, reasonOptions }) => {
  const preferred = `${reportDefaultReason || ''}`.trim();
  if (preferred) {
    return preferred;
  }
  return `${reasonOptions?.[0]?.value || ''}`.trim();
};

const buildSuccessSubtitle = ({ type, nextState }) => {
  if (type === 'mute') {
    return nextState
      ? "You won't see drops or messages from this user."
      : "You'll start seeing drops from this user again.";
  }
  if (type === 'block') {
    return nextState
      ? "You won't see drops or messages from this user."
      : "You'll be able to interact with this user again.";
  }
  return '';
};

const SafetyOptionRow = ({
  title,
  description,
  iconName,
  iconColor = 'stateActive',
  danger = false,
  isLast = false,
  onPress,
  disabled = false,
  styles,
}) => {
  return (
    <RTouch onPress={onPress} disabled={disabled} enableSpring springScale={0.99}>
      <RView style={[styles.optionRow, !isLast && styles.optionRowDivider]}>
        <RView row itemsCenter style={styles.optionRowMain}>
          <RView center style={styles.optionIconBubble}>
            <RIcon name={iconName} size={20} color={iconColor} />
          </RView>
          <RView flex1 style={styles.optionTextWrap}>
            <RText type="T2" color={danger ? 'error' : 'textHigh'} numberOfLines={1}>
              {title}
            </RText>
            {description ? (
              <RText type="T3" color={danger ? 'error' : 'textLow'} style={styles.optionDescription}>
                {description}
              </RText>
            ) : null}
          </RView>
        </RView>
        <RIcon name="chevron-right" size={20} color={danger ? 'error' : 'stateActive'} />
      </RView>
    </RTouch>
  );
};

const SafetyActionSheetBase = forwardRef(({
  appName = 'projectk',
  optionTitle = 'Options',
  username = '',
  reportTitle = 'Report',
  reportReasonOptions = [],
  reportDefaultReason = '',
  isMuted = false,
  isBlocked = false,
  showReportOption = true,
  showMuteOption = true,
  showBlockOption = true,
  showHideOption = false,
  showDeleteOption = false,
  showShareOption = false,
  shareLabel = 'Share',
  onShare,
  onHide,
  onDelete,
  onSubmitReport,
  onToggleMute,
  onToggleBlock,
  onDismiss,
}, ref) => {
  const theme = useTheme();
  const themeColors = theme?.themeColors;
  const styles = useMemo(() => createStyles(themeColors || {}), [themeColors]);

  const [activeStep, setActiveStep] = useState(SAFETY_ACTION_SHEET_STEPS.OPTIONS);
  const [pending, setPending] = useState(false);
  const [reportReason, setReportReason] = useState(resolveDefaultReason({
    reportDefaultReason,
    reasonOptions: reportReasonOptions,
  }));
  const [reportNotes, setReportNotes] = useState('');
  const [successState, setSuccessState] = useState(getDefaultSuccessState(appName));

  const payload = useMemo(() => ({
    optionTitle,
    username,
    reportTitle,
    reportReasonOptions,
    reportDefaultReason,
    isMuted,
    isBlocked,
    showReportOption,
    showMuteOption,
    showBlockOption,
    showHideOption,
    showDeleteOption,
    showShareOption,
    shareLabel,
  }), [
    isBlocked,
    isMuted,
    optionTitle,
    reportDefaultReason,
    reportReasonOptions,
    reportTitle,
    shareLabel,
    showBlockOption,
    showDeleteOption,
    showHideOption,
    showMuteOption,
    showReportOption,
    showShareOption,
    username,
  ]);

  const resetInternalState = useCallback(() => {
    const defaultReason = resolveDefaultReason({
      reportDefaultReason: payload.reportDefaultReason,
      reasonOptions: payload.reportReasonOptions,
    });
    setActiveStep(SAFETY_ACTION_SHEET_STEPS.OPTIONS);
    setPending(false);
    setReportReason(defaultReason);
    setReportNotes('');
    setSuccessState(getDefaultSuccessState(appName));
  }, [appName, payload.reportDefaultReason, payload.reportReasonOptions]);

  const sheetRef = useRef(null);

  const closeSheet = useCallback(() => {
    sheetRef?.current?.dismiss?.();
  }, []);

  const openSheet = useCallback(() => {
    resetInternalState();
    sheetRef?.current?.present?.();
  }, [resetInternalState]);

  useImperativeHandle(ref, () => ({
    open: openSheet,
    close: closeSheet,
  }), [closeSheet, openSheet]);

  const requestClose = useCallback(() => {
    closeSheet();
  }, [closeSheet]);

  const handleOpenReport = useCallback(() => {
    if (pending) {
      return;
    }
    setActiveStep(SAFETY_ACTION_SHEET_STEPS.REPORT);
  }, [pending]);

  const handleOpenMuteConfirm = useCallback(() => {
    if (pending) {
      return;
    }
    setActiveStep(SAFETY_ACTION_SHEET_STEPS.MUTE_CONFIRM);
  }, [pending]);

  const handleOpenBlockConfirm = useCallback(() => {
    if (pending) {
      return;
    }
    setActiveStep(SAFETY_ACTION_SHEET_STEPS.BLOCK_CONFIRM);
  }, [pending]);

  const handleOpenDeleteConfirm = useCallback(() => {
    if (pending) {
      return;
    }
    setActiveStep(SAFETY_ACTION_SHEET_STEPS.DELETE_CONFIRM);
  }, [pending]);

  const handleHideDrop = useCallback(async () => {
    if (pending || typeof onHide !== 'function') {
      return;
    }
    setPending(true);
    try {
      await onHide();
      requestClose();
    } finally {
      setPending(false);
    }
  }, [onHide, pending, requestClose]);

  const handleShare = useCallback(async () => {
    if (pending || typeof onShare !== 'function') {
      return;
    }
    setPending(true);
    try {
      await onShare();
      requestClose();
    } finally {
      setPending(false);
    }
  }, [onShare, pending, requestClose]);

  const handleDeleteDrop = useCallback(async () => {
    if (pending || typeof onDelete !== 'function') {
      return;
    }
    setPending(true);
    try {
      await onDelete();
      requestClose();
    } finally {
      setPending(false);
    }
  }, [onDelete, pending, requestClose]);

  const handleSubmitReport = useCallback(async () => {
    if (pending || typeof onSubmitReport !== 'function') {
      return;
    }
    setPending(true);
    try {
      await onSubmitReport({
        reason: reportReason,
        notes: reportNotes,
      });
      setSuccessState({
        ...getDefaultSuccessState(appName),
        showBlockOption: true,
      });
      setActiveStep(SAFETY_ACTION_SHEET_STEPS.SUCCESS);
    } finally {
      setPending(false);
    }
  }, [appName, onSubmitReport, pending, reportNotes, reportReason]);

  const handleToggleMute = useCallback(async () => {
    if (pending || typeof onToggleMute !== 'function') {
      return;
    }
    setPending(true);
    try {
      const result = await onToggleMute();
      const nextMuted = typeof result?.nextMuted === 'boolean'
        ? result.nextMuted
        : !payload.isMuted;
      const handle = payload.username ? `@${payload.username}` : '@user';
      setSuccessState({
        ...getDefaultSuccessState(appName),
        title: `${handle} ${nextMuted ? 'muted' : 'unmuted'}`,
        subtitle: buildSuccessSubtitle({ type: 'mute', nextState: nextMuted }),
        iconName: nextMuted ? 'volume-off' : 'shield-check',
        iconColor: nextMuted ? 'stateActive' : 'stateActive',
      });
      setActiveStep(SAFETY_ACTION_SHEET_STEPS.SUCCESS);
    } finally {
      setPending(false);
    }
  }, [appName, onToggleMute, payload.isMuted, payload.username, pending]);

  const handleToggleBlock = useCallback(async () => {
    if (pending || typeof onToggleBlock !== 'function') {
      return;
    }
    setPending(true);
    try {
      const result = await onToggleBlock();
      const nextBlocked = typeof result?.nextBlocked === 'boolean'
        ? result.nextBlocked
        : !payload.isBlocked;
      const handle = payload.username ? `@${payload.username}` : '@user';
      setSuccessState({
        ...getDefaultSuccessState(appName),
        title: `${handle} ${nextBlocked ? 'blocked' : 'unblocked'}`,
        subtitle: buildSuccessSubtitle({ type: 'block', nextState: nextBlocked }),
        iconName: nextBlocked ? 'user-remove' : 'shield-check',
        iconColor: nextBlocked ? 'error' : 'stateActive',
      });
      setActiveStep(SAFETY_ACTION_SHEET_STEPS.SUCCESS);
    } finally {
      setPending(false);
    }
  }, [appName, onToggleBlock, payload.isBlocked, payload.username, pending]);

  const handleOpenBlockFromSuccess = useCallback(() => {
    if (pending || !payload.username) {
      return;
    }
    setActiveStep(SAFETY_ACTION_SHEET_STEPS.BLOCK_CONFIRM);
  }, [payload.username, pending]);

  const handleSheetChanges = useCallback((index) => {
    if (index === -1) {
      resetInternalState();
      onDismiss?.();
    }
  }, [onDismiss, resetInternalState]);

  const renderBackdrop = useCallback((props) => (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      opacity={0.75}
      disappearsOnIndex={-1}
    />
  ), []);

  const usernameHandle = payload.username ? `@${payload.username}` : '@user';
  const showReport = Boolean(payload.showReportOption);
  const showMute = Boolean(payload.showMuteOption);
  const showBlock = Boolean(payload.showBlockOption);
  const showHide = Boolean(payload.showHideOption);
  const showDelete = Boolean(payload.showDeleteOption);
  const showShare = Boolean(payload.showShareOption);
  const optionRows = [
    showReport ? 'report' : null,
    showMute ? 'mute' : null,
    showBlock ? 'block' : null,
    showHide ? 'hide' : null,
    showDelete ? 'delete' : null,
    showShare ? 'share' : null,
  ].filter(Boolean);
  const isLastOption = key => optionRows[optionRows.length - 1] === key;

  return (
    <BottomSheetModal
      ref={sheetRef}
      enableDynamicSizing={true}
      backgroundStyle={styles.sheetBackground}
      handleIndicatorStyle={styles.handleIndicator}
      onChange={handleSheetChanges}
      backdropComponent={renderBackdrop}
    >
      <BottomSheetView style={styles.sheetBody}>
        <RView flex1>
          {activeStep === SAFETY_ACTION_SHEET_STEPS.OPTIONS && (
            <RView style={styles.stepContainer}>
              <RView style={styles.sheetHeader}>
                <RText type="T1" color="textHigh" center style={styles.headerTitle}>
                  {payload.optionTitle}
                </RText>
                <RText type="T3" color="textLow" center>
                  {usernameHandle}
                </RText>
              </RView>

              <RView style={styles.sectionCard}>
                {showReport ? (
                  <SafetyOptionRow
                    title={payload.reportTitle}
                    description="Send a report for review."
                    iconName="shield-check"
                    iconColor="warning"
                    onPress={handleOpenReport}
                    disabled={pending}
                    isLast={isLastOption('report')}
                    styles={styles}
                  />
                ) : null}

                {showMute ? (
                  <SafetyOptionRow
                    title={`${payload.isMuted ? 'Unmute' : 'Mute'} ${usernameHandle}`}
                    description={payload.isMuted
                      ? 'Allow this user to appear in your feed again.'
                      : 'Hide this user without blocking them.'}
                    iconName="volume-off"
                    iconColor="stateActive"
                    onPress={handleOpenMuteConfirm}
                    disabled={pending}
                    isLast={isLastOption('mute')}
                    styles={styles}
                  />
                ) : null}

                {showBlock ? (
                  <SafetyOptionRow
                    title={`${payload.isBlocked ? 'Unblock' : 'Block'} ${usernameHandle}`}
                    description={payload.isBlocked
                      ? 'Restore interactions with this user.'
                      : "Prevent this user from interacting with you."}
                    iconName="user-remove"
                    iconColor="error"
                    danger
                    onPress={handleOpenBlockConfirm}
                    disabled={pending}
                    isLast={isLastOption('block')}
                    styles={styles}
                  />
                ) : null}

                {showHide ? (
                  <SafetyOptionRow
                    title="Hide Drop"
                    description="Remove this drop from your current feed."
                    iconName="close"
                    iconColor="stateActive"
                    onPress={handleHideDrop}
                    disabled={pending}
                    isLast={isLastOption('hide')}
                    styles={styles}
                  />
                ) : null}

                {showDelete ? (
                  <SafetyOptionRow
                    title="Delete Drop"
                    description="Permanently delete this voice drop."
                    iconName="trash"
                    iconColor="error"
                    danger
                    onPress={handleOpenDeleteConfirm}
                    disabled={pending}
                    isLast={isLastOption('delete')}
                    styles={styles}
                  />
                ) : null}

                {showShare ? (
                  <SafetyOptionRow
                    title={payload.shareLabel}
                    description="Share this drop with others."
                    iconName="share"
                    iconColor="stateActive"
                    onPress={handleShare}
                    disabled={pending}
                    isLast={isLastOption('share')}
                    styles={styles}
                  />
                ) : null}
              </RView>

              <RTouch onPress={requestClose} disabled={pending}>
                <RView center style={[styles.secondaryButton, pending ? styles.buttonDisabled : null]}>
                  <RText type="T4" color="textLow" weight="semibold">Cancel</RText>
                </RView>
              </RTouch>
            </RView>
          )}

          {activeStep === SAFETY_ACTION_SHEET_STEPS.REPORT && (
            <ReportReasonSheet
              title={payload.reportTitle}
              appName={appName}
              reasonOptions={payload.reportReasonOptions}
              selectedReason={reportReason}
              onSelectReason={setReportReason}
              notes={reportNotes}
              onChangeNotes={setReportNotes}
              pending={pending}
              onSubmit={handleSubmitReport}
              onCancel={requestClose}
            />
          )}

          {activeStep === SAFETY_ACTION_SHEET_STEPS.MUTE_CONFIRM && (
            <RView style={styles.stepContainer}>
              <RView style={styles.sectionCard}>
                <RView style={styles.stateCardContent}>
                  <RView center style={styles.confirmIconWrap}>
                    <RIcon name="volume-off" size={34} color="stateActive" />
                  </RView>
                  <RText type="T2" color="textHigh" center>
                    {payload.isMuted ? 'Unmute' : 'Mute'} {usernameHandle}?
                  </RText>
                  <RText type="T3" color="textLow" center style={styles.stateDescription}>
                    {payload.isMuted
                      ? "You'll start seeing drops from this user again."
                      : "You won't see drops or messages from this user."}
                  </RText>
                </RView>
              </RView>

              <RView row gap="sm">
                <RTouch onPress={handleToggleMute} disabled={pending} flex1>
                  <RView center style={[styles.primaryButton, pending ? styles.buttonDisabled : null]}>
                    <RText type="T4" color="textInverse" weight="semibold">
                      {pending ? 'Please wait...' : (payload.isMuted ? 'Unmute' : 'Mute')}
                    </RText>
                  </RView>
                </RTouch>
                <RTouch onPress={requestClose} disabled={pending} flex1>
                  <RView center style={[styles.secondaryButton, pending ? styles.buttonDisabled : null]}>
                    <RText type="T4" color="textLow" weight="semibold">Cancel</RText>
                  </RView>
                </RTouch>
              </RView>
            </RView>
          )}

          {activeStep === SAFETY_ACTION_SHEET_STEPS.BLOCK_CONFIRM && (
            <RView style={styles.stepContainer}>
              <RView style={styles.sectionCard}>
                <RView style={styles.stateCardContent}>
                  <RView center style={styles.confirmIconWrap}>
                    <RIcon name="user-remove" size={34} color="error" />
                  </RView>
                  <RText type="T2" color="textHigh" center>
                    {payload.isBlocked ? 'Unblock' : 'Block'} {usernameHandle}?
                  </RText>
                  <RText type="T3" color="textLow" center style={styles.stateDescription}>
                    {payload.isBlocked
                      ? "You'll be able to interact with this user again."
                      : "They won't be able to message you or interact with your drops."}
                  </RText>
                </RView>
              </RView>

              <RView row gap="sm">
                <RTouch onPress={handleToggleBlock} disabled={pending} flex1>
                  <RView center style={[styles.primaryButtonDanger, pending ? styles.buttonDisabled : null]}>
                    <RText type="T4" color="textInverse" weight="semibold">
                      {pending ? 'Please wait...' : (payload.isBlocked ? 'Unblock' : 'Block')}
                    </RText>
                  </RView>
                </RTouch>
                <RTouch onPress={requestClose} disabled={pending} flex1>
                  <RView center style={[styles.secondaryButton, pending ? styles.buttonDisabled : null]}>
                    <RText type="T4" color="textLow" weight="semibold">Cancel</RText>
                  </RView>
                </RTouch>
              </RView>
            </RView>
          )}

          {activeStep === SAFETY_ACTION_SHEET_STEPS.DELETE_CONFIRM && (
            <RView style={styles.stepContainer}>
              <RView style={styles.sectionCard}>
                <RView style={styles.stateCardContent}>
                  <RView center style={styles.confirmIconWrap}>
                    <RIcon name="trash" size={34} color="error" />
                  </RView>
                  <RText type="T2" color="textHigh" center>
                    Delete this drop?
                  </RText>
                  <RText type="T3" color="textLow" center style={styles.stateDescription}>
                    This action is permanent and cannot be undone.
                  </RText>
                </RView>
              </RView>

              <RView row gap="sm">
                <RTouch onPress={handleDeleteDrop} disabled={pending} flex1>
                  <RView center style={[styles.primaryButtonDanger, pending ? styles.buttonDisabled : null]}>
                    <RText type="T4" color="textInverse" weight="semibold">
                      {pending ? 'Please wait...' : 'Delete'}
                    </RText>
                  </RView>
                </RTouch>
                <RTouch onPress={requestClose} disabled={pending} flex1>
                  <RView center style={[styles.secondaryButton, pending ? styles.buttonDisabled : null]}>
                    <RText type="T4" color="textLow" weight="semibold">Cancel</RText>
                  </RView>
                </RTouch>
              </RView>
            </RView>
          )}

          {activeStep === SAFETY_ACTION_SHEET_STEPS.SUCCESS && (
            <RView style={styles.stepContainer}>
              <RView style={styles.sectionCard}>
                <RView style={styles.stateCardContent}>
                  <RView center style={styles.confirmIconWrap}>
                    <RIcon name={successState.iconName} size={34} color={successState.iconColor} />
                  </RView>
                  <RText type="T2" color="textHigh" center>{successState.title}</RText>
                  <RText type="T3" color="textLow" center style={styles.stateDescription}>{successState.subtitle}</RText>
                </RView>
              </RView>

              {successState.showBlockOption && payload.username ? (
                <RTouch onPress={handleOpenBlockFromSuccess} disabled={pending}>
                  <RView center style={[styles.secondaryButton, pending ? styles.buttonDisabled : null]}>
                    <RText type="T4" color="textLow" weight="semibold">
                      {`${payload.isBlocked ? 'Unblock' : 'Block'} ${usernameHandle}`}
                    </RText>
                  </RView>
                </RTouch>
              ) : null}

              <RTouch onPress={requestClose} disabled={pending}>
                <RView center style={[styles.primaryButton, pending ? styles.buttonDisabled : null]}>
                  <RText type="T4" color="textInverse" weight="semibold">Done</RText>
                </RView>
              </RTouch>
            </RView>
          )}
        </RView>
      </BottomSheetView>
    </BottomSheetModal>
  );
});

SafetyActionSheetBase.displayName = 'SafetyActionSheet';

const createStyles = (colors = {}) => {
  const settingsTheme = buildSettingsTheme(colors);

  return StyleSheet.create({
    sheetBackground: {
      backgroundColor: settingsTheme.screenBackground,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(42,49,66,0.6)',
    },
    handleIndicator: {
      backgroundColor: colors.strokeHigh || colors.stateActive || colors.primary || '#4DA6FF',
    },
    sheetBody: {
      flex: 1,
      minHeight: 0,
    },
    stepContainer: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 16,
      gap: 12,
    },
    sheetHeader: {
      alignItems: 'center',
      gap: 4,
      marginBottom: 2,
    },
    headerTitle: {
      letterSpacing: -0.3,
    },
    sectionCard: {
      borderRadius: 24,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(42,49,66,0.6)',
      backgroundColor: settingsTheme.cardBackground,
    },
    optionRow: {
      minHeight: 96,
      paddingHorizontal: 16,
      paddingVertical: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    optionRowDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider || 'rgba(90,48,173,0.18)',
    },
    optionRowMain: {
      flex: 1,
      minWidth: 0,
    },
    optionIconBubble: {
      width: 58,
      height: 58,
      borderRadius: 29,
      marginRight: 14,
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    optionTextWrap: {
      minWidth: 0,
    },
    optionDescription: {
      marginTop: 5,
      lineHeight: 24,
      flexShrink: 1,
    },
    confirmIconWrap: {
      width: 86,
      height: 86,
      borderRadius: 43,
      alignSelf: 'center',
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(42,49,66,0.6)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    stateCardContent: {
      paddingHorizontal: 16,
      paddingVertical: 18,
      gap: 10,
    },
    stateDescription: {
      lineHeight: 28,
    },
    primaryButton: {
      borderRadius: 16,
      minHeight: 56,
      borderWidth: 1,
      borderColor: colors.primary || '#4DA6FF',
      backgroundColor: colors.primary || '#4DA6FF',
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    primaryButtonDanger: {
      borderRadius: 16,
      minHeight: 56,
      borderWidth: 1,
      borderColor: colors.error || '#E5487D',
      backgroundColor: colors.error || '#E5487D',
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    secondaryButton: {
      borderRadius: 16,
      minHeight: 56,
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(42,49,66,0.6)',
      backgroundColor: settingsTheme.cardBackground,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    buttonDisabled: {
      opacity: 0.65,
    },
  });
};

export const SafetyActionSheet = memo(SafetyActionSheetBase);
