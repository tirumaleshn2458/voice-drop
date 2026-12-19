import React from "react"
import { Switch } from "react-native-switch"
import { DS } from "../designSystem"
import { useTheme } from "../../customStyles/main";

export const RSlider = (
    {
        value,
        setValue
    }
) => {
    const theme = useTheme();
    const colors = theme?.themeColors || DS.COLORS_DARK;
    return (
        <Switch
            value={value}
            onValueChange={() => {setValue(!value)}}
            disabled={false}
            activeText={'On'}
            inActiveText={'Off'}
            circleSize={20}
            barHeight={32.5}                        
            circleBorderWidth={1}                            
            backgroundActive={colors.textHigh}
            backgroundInactive={'transparent'}
            circleActiveColor={colors.bgInput}
            circleInActiveColor={colors.textHigh}                        
            circleBorderInactiveColor={colors.bgInput}                                                    
            circleBorderActiveColor={colors.textHigh}                            
            changeValueImmediately={true} // if rendering inside circle, change state immediately or wait for animation to complete
            innerCircleStyle={{ alignItems: "center", justifyContent: "center", borderWidth: 0 }} // style for inner animated circle for what you (may) be rendering inside the circle
            containerStyle = {{borderColor: colors.textHigh, borderWidth: 1}}
            renderActiveText={false}
            renderInActiveText={false}
            switchLeftPx={3} // denominator for logic when sliding to TRUE position. Higher number = more space from RIGHT of the circle to END of the slider
            switchRightPx={2.5} // denominator for logic when sliding to FALSE position. Higher number = more space from LEFT of the circle to BEGINNING of the slider
            switchWidthMultiplier={2.5} // multiplied by the `circleSize` prop to calculate total width of the Switch
            switchBorderRadius={50} // Sets the border Radius of the switch slider. If unset, it remains the circleSize.
        />
    )
}
