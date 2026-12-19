import React from "react";
import { View } from "react-native";


export const RAnimatedView = ({children, duration: _duration = 100, ...rest}) => {
    return <View {...rest}>{children}</View>
}
