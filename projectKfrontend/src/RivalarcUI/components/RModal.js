import React from "react";
import { Modal, Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";


export const RModal = ({children, transparent = true, visible = true, animationType = "fade", ...rest}) => {
    return (
        <Modal animationType={animationType} transparent = {transparent} visible={visible} {...rest}>
            <GestureHandlerRootView
                style={{ flex: 1 }}
                unstable_forceActive={Platform.OS === "android"}
            >
                {children}
            </GestureHandlerRootView>
        </Modal>
    )
}
