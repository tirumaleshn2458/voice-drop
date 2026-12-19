import React, { useRef, useEffect, useState } from "react";
import {
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform } from
"react-native";
import { RView } from "./RView";
import { RText } from "./RText";
import { RButton } from "./RButton";
import { DS } from "../designSystem";
import { PieLoading } from "../loaders/spinners/core";
import { useTheme } from "../../customStyles/main";

export const ROtpModal = ({
  visible = false,
  onClose = () => {},
  title = "Enter Code",
  caption = "Enter the verification code.",
  length = 6,
  onConfirm = () => {}, // <-- final OTP returned to parent
  loading,
  verified,
  verifiedText = "OTP verified successfully",
  attemptsLeft,
  errorText = "",
  retrySeconds = 30,
  onRetry = () => {}
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors || DS.COLORS_DARK;

  const [otp, setOtp] = useState(""); // OTP handled internally
  const inputRefs = useRef([]);

  // Reset OTP whenever modal opens or closes
  useEffect(() => {
    if (!visible) setOtp("");
  }, [visible]);

  // Retry timer state
  const [retryTimer, setRetryTimer] = useState(0);

  useEffect(() => {
    let timer;
    if (retryTimer > 0) {
      timer = setInterval(() => setRetryTimer((prev) => prev - 1), 1000);
    }
    return () => clearInterval(timer);
  }, [retryTimer]);

  const startRetryCountdown = () => {
    setRetryTimer(retrySeconds);
  };

  const isLocked = (loading || verified) && !errorText;

  // MAIN INPUT HANDLER
  const handleChange = (text, index) => {
    if (isLocked) return;
    if (!/^\d*$/.test(text)) return;

    const arr = Array.from({ length }, (_, i) => otp[i] || "");
    arr[index] = text.slice(-1);

    const newOtp = arr.join("");
    setOtp(newOtp);

    // Move to next input
    if (text && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    // Check if complete
    const isComplete = arr.every((c) => c !== "");

    if (isComplete && !loading && !verified) {
      onConfirm(newOtp); // <-- return OTP to parent
    }
  };

  const handleBackspace = (index) => {
    if (isLocked) return;

    if (!otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: DS.SPACING.lg,
          backgroundColor: colors.mainFade
        }}>
        
        <RView bg="bgElevated" radius="lg" p="xl" gap="lg" maxW={380} items={"center"}>
          
          <RText type="T1" center>{title}</RText>
          <RText type="T4" color="textMedium" center>{caption}</RText>          
          <RView itemsCenter gap="sm">
            {/* Retry Button */}
            <RButton
              title="Resend OTP"
              type="secondary"
              fullWidth
              disabled={retryTimer > 0}
              onPress={() => {
                startRetryCountdown();
                onRetry();
                setOtp("");
              }}
              style={{
                opacity: retryTimer > 0 ? 0 : 1 // disable look
              }} />
            

            {/* Retry Timer */}
            {retryTimer > 0 &&
            <RView flex1 absoluteCenter>
                <RText type="T4" color="textMedium" center>
                  Retry in {retryTimer}s
                </RText>
              </RView>
            }

          </RView>


          {/* OTP BOXES */}
          <RView row gap="md" mt="md">
            {Array.from({ length }).map((_, index) =>
            <RView
              key={index}
              width={50}
              height={55}
              radius="md"
              bg="bgCard"
              justifyCenter itemsCenter bw={

              DS.BORDERS.thin} bc={
              otp[index] ? colors.primary : colors.strokeLow}>

              
                <TextInput
                ref={(r) => inputRefs.current[index] = r}
                value={otp[index] || ""}
                editable={!isLocked}
                maxLength={1}
                keyboardType="number-pad"
                onChangeText={(t) => handleChange(t, index)}
                onKeyPress={({ nativeEvent }) =>
                nativeEvent.key === "Backspace" && handleBackspace(index)
                }
                style={{
                  fontSize: 24,
                  color: colors.textHigh,
                  textAlign: "center",
                  width: "100%",
                  height: "100%",
                  padding: 0,
                  opacity: isLocked ? 0.6 : 1
                }} />
              
              </RView>
            )}
          </RView>

          {/* Attempts */}
          {attemptsLeft !== undefined && attemptsLeft !== null &&
          <RText type="T4" weight="semibold" color="warning">
              Attempts left: {attemptsLeft}
            </RText>
          }

          {/* Error */}
          {!!errorText &&
          <RText type="T4" color="error" center>{errorText}</RText>
          }          

          {/* Buttons */}
          <RView gap="md" width="100%">
            <RButton title="Cancel" type="ghost" fullWidth onPress={onClose} disabled={loading} />            

            {loading &&
            <RView absoluteCenter>
                <PieLoading color={colors.textHigh} />
              </RView>
            }
          </RView>

          {/* Verified Overlay */}
          {verified &&
          <RView absoluteCenter flex1 bg="bgCard" gap="lg" radius={'md'} shadow overflow={'hidden'}>
              <RText type="T2" color="success" center>{verifiedText}</RText>
              <RButton title="Close" onPress={onClose} type="ghost" />
            </RView>
          }

        </RView>
      </KeyboardAvoidingView>
    </Modal>);

};