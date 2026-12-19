import React, { memo, useMemo } from 'react';
import {
  Keyboard,
  Platform,
  StyleSheet,
  TouchableWithoutFeedback,
} from 'react-native';
import { BottomSheetScrollView } from '@gorhom/bottom-sheet';

import { RView } from '../../components/RView';
import { RText } from '../../components/RText';
import { RIcon } from '../../components/RIcon';
import { RTouch } from '../../components/RTouch';
import { RTextField } from '../../components/RInput';
import { useTheme } from '../../../customStyles/main';
import { DS } from '../../designSystem';
import { buildSettingsTheme } from '../../../screens/settings/themeTokens';
import { height } from '../../../constants';

const MAX_NOTES_LENGTH = 250;

const buildStyles = (colors = {}) => {
  const settingsTheme = buildSettingsTheme(colors);

  return StyleSheet.create({
    keyboardContainer: {
      flex: 1,
    },
    keyboardContent: {
      flex: 1,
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
    sectionCard: {
      borderRadius: 24,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(42,49,66,0.6)',
      backgroundColor: settingsTheme.cardBackground,
    },
    headerCardContent: {
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    titleIconWrap: {
      width: 58,
      height: 58,
      borderRadius: 29,
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.iconBubbleBackground,
      marginRight: 14,
    },
    titleDescription: {
      marginTop: 5,
      lineHeight: 24,
      flexShrink: 1,
    },
    scrollableArea: {
      flexGrow: 0,
    },
    scrollableContent: {
      paddingBottom: 12,
      gap: 12,
    },
    sectionLabel: {
      letterSpacing: 1.6,
      textTransform: 'uppercase',
      marginBottom: 2,
    },
    reasonListCard: {
      borderRadius: 24,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(42,49,66,0.6)',
      backgroundColor: settingsTheme.cardBackground,
    },
    reasonOptionRow: {
      minHeight: 92,
      paddingHorizontal: 16,
      paddingVertical: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    reasonOptionRowDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.divider || 'rgba(90,48,173,0.18)',
    },
    reasonOptionRowSelected: {
      backgroundColor: 'rgba(134,108,244,0.12)',
    },
    reasonOptionMain: {
      flex: 1,
      minWidth: 0,
    },
    reasonOptionIconBubble: {
      width: 52,
      height: 52,
      borderRadius: 26,
      marginRight: 14,
      borderWidth: 1,
      borderColor: colors.strokeLow || 'rgba(90,48,173,0.10)',
      backgroundColor: settingsTheme.iconBubbleBackground,
    },
    notesCard: {
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.strokeMed || 'rgba(42,49,66,0.6)',
      backgroundColor: settingsTheme.cardBackground,
      paddingHorizontal: 16,
      paddingVertical: 14,
      gap: 10,
    },
    notesInput: {
      marginTop: 2,
    },
    notesInputContainer: {
      borderRadius: 14,
      borderColor: colors.strokeMed || 'rgba(42,49,66,0.6)',
      backgroundColor: settingsTheme.screenBackground,
      
      alignItems: 'flex-start',
      paddingTop: 10,
    },
    notesCounterWrap: {
      alignItems: 'flex-end',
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

const ReportReasonSheetBase = ({
  title,
  appName,
  reasonOptions,
  selectedReason,
  onSelectReason,
  notes,
  onChangeNotes,
  onSubmit,
  onCancel,
  pending = false,
  maxLength = MAX_NOTES_LENGTH,
  submitLabel = 'Submit Report',
  cancelLabel = 'Cancel',
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors || DS.COLORS_DARK;
  const styles = useMemo(() => buildStyles(colors), [colors]);
  const safeReasonOptions = Array.isArray(reasonOptions) ? reasonOptions : [];
  const safeNotes = typeof notes === 'string' ? notes : '';
  const safeMaxLength = Number.isFinite(Number(maxLength))
    ? Math.max(1, Math.round(Number(maxLength)))
    : MAX_NOTES_LENGTH;

  return (
    <RView style={styles.keyboardContainer}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <RView style={styles.keyboardContent}>
          <RView style={styles.sheetHeader}>
            <RText type="T1" color="textHigh" center>{title}</RText>
            <RText type="T3" color="textLow" center>
              {`Help us keep ${appName} safe for everyone.`}
            </RText>
          </RView>
          <RView
            gap={'sm'}
          >
            <RText type="T4" color="textLow" style={styles.sectionLabel}>
              Choose A Reason
            </RText>

            <RView style={styles.reasonListCard} height={height*0.45}>
              <RView scroll>
                {safeReasonOptions.map((reasonOption, index) => {
                const selected = selectedReason === reasonOption.value;
                const isLast = index === safeReasonOptions.length - 1;
                return (
                  <RTouch
                    key={`report-reason-${reasonOption.value}`}
                    onPress={() => onSelectReason?.(reasonOption.value)}
                    disabled={pending}
                    enableSpring
                    springScale={0.99}
                  >
                    <RView
                      style={[
                        styles.reasonOptionRow,
                        !isLast ? styles.reasonOptionRowDivider : null,
                        selected ? styles.reasonOptionRowSelected : null,
                      ]}
                    >
                      <RView row itemsCenter style={styles.reasonOptionMain}>
                        <RView center style={styles.reasonOptionIconBubble}>
                          <RIcon
                            name={reasonOption.icon}
                            size={18}
                            color={selected ? 'stateActive' : (reasonOption.iconColor || 'iconHigh')}
                          />
                        </RView>
                        <RText type="T2" color={selected ? 'stateActive' : 'textHigh'} numberOfLines={2}>
                          {reasonOption.value}
                        </RText>
                      </RView>
                      <RIcon name="chevron-right" size={20} color={selected ? 'stateActive' : 'iconHigh'} />
                    </RView>
                  </RTouch>
                );
              })}
              </RView>
            </RView>

            <RText type="T4" color="textLow" style={styles.sectionLabel}>
              Notes (Optional)
            </RText>

            <RView>
              <RTextField
                placeholder="Add more detail (optional)..."
                value={safeNotes}
                onChangeText={onChangeNotes}
                multiline
                numberOfLines={4}
                maxLength={safeMaxLength}
                keyboardAvoidDynamic
                keyboardAvoidPadding={10}
                rootStyle={styles.notesInput}
                containerStyle={styles.notesInputContainer}
              />
              <RView style={styles.notesCounterWrap}>
                <RText type="T5" color="textLow">
                  {`${safeNotes.length} / ${safeMaxLength}`}
                </RText>
              </RView>
            </RView>
          </RView>

          <RView row gap="sm">
            <RTouch onPress={onSubmit} disabled={pending} flex1>
              <RView center style={[styles.primaryButton, pending ? styles.buttonDisabled : null]}>
                <RText type="T4" color="textInverse" weight="semibold">
                  {pending ? 'Submitting...' : submitLabel}
                </RText>
              </RView>
            </RTouch>
            <RTouch onPress={onCancel} disabled={pending} flex1>
              <RView center style={[styles.secondaryButton, pending ? styles.buttonDisabled : null]}>
                <RText type="T4" color="textLow" weight="semibold">{cancelLabel}</RText>
              </RView>
            </RTouch>
          </RView>
        </RView>
      </TouchableWithoutFeedback>
    </RView>
  );
};

export const ReportReasonSheet = memo(ReportReasonSheetBase);
ReportReasonSheet.displayName = 'ReportReasonSheet';
