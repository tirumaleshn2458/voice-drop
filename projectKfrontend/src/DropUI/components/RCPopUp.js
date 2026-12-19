import React from "react";
import { Modal } from "react-native";
import { RView } from "./RView";
import { RText } from "./RText";
import { RButton } from "./RButton";

export const RCPopUp = ({
  visible,
  onClose,
  title,
  caption,
  confirmText = "Confirm",
  cancelText = "Cancel",
  onConfirm,
  showCancel = true,
  progress = false,
  progressText = "Processing...",
  errorText = ""
}) => {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      
            <RView flex1 bg="shadow" px="md" itemsCenter center>
                <RView p="md" py="lg" radius="lg" bg="bgContainer" gap="md">

                    {/* Title */}
                    <RText type="T2" align={"center"}>
                        {title}
                    </RText>

                    {/* Caption */}
                    <RText type="T3" color="highlight" align={"center"}>
                        {caption}
                    </RText>

                    {/* Buttons */}
                    <RView py="lg" gap="md">
                        <RButton
              title={progress ? progressText : confirmText}
              onPress={onConfirm}
              disabled={progress}
              style={{ opacity: progress ? 0.6 : 1 }} />
            

                        {showCancel &&
            <RButton
              title={cancelText}
              type="secondary"
              onPress={onClose}
              disabled={progress}
              style={{ opacity: progress ? 0.5 : 1 }} />

            }
                    </RView>

                    {/* Error Text */}
                    {!!errorText &&
          <RText type="T3" color="error" align={"center"}>
                            {errorText}
                        </RText>
          }

                </RView>
            </RView>
        </Modal>);

};