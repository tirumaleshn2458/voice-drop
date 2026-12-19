import React from "react";
import { RModal } from "./RModal";
import { RView } from "./RView";
import { RText } from "./RText";
import { RButton } from "./RButton";
import { VStack } from "./VStack";
import { RScreen } from "./RScreen";
export const RAlert = ({
  visible,
  title,
  message,
  primaryAction,
  secondaryAction,
  onClose,
}) => {
  return (
    <RModal visible={visible} onClose={onClose} center>
        <RScreen safe flex1 itemsCenter center bg = {'mainFade'}>
            <RView p="lg" radius="md" bg={'bgContainer'} mx={'md'}>
                <VStack gap="md">
                    {title && (
                        <RText type="T2" weight="bold" align="center">
                        {title}
                        </RText>
                    )}

                    {message && (
                        <RText type="T4" align="center">
                        {message}
                        </RText>
                    )}

                    <RView row gap={'md'}>
                        {primaryAction && (
                            <RButton
                                title={primaryAction.label}
                                onPress={primaryAction.onPress}
                                type={primaryAction.type || "primary"}
                                flex1
                            />
                            )}

                            {secondaryAction && (
                            <RButton
                                title={secondaryAction.label}
                                onPress={secondaryAction.onPress}
                                type={secondaryAction.type || "secondary"}
                                flex1
                            />
                            )}
                    </RView>
                </VStack>
            </RView>
        </RScreen>
    </RModal>
  );
};
