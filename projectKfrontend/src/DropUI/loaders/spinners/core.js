import * as Progress from 'react-native-progress';
import { DS } from '../../designSystem';
import { useTheme } from "../../../customStyles/main";

export const PieLoading = ({color = '', size = 35}) => {
    const theme = useTheme();
    const colors = theme?.themeColors || DS.COLORS_DARK;
    const mainColor = colors[color] || color || colors.textHigh;
    return (
        <Progress.Circle size={size} borderWidth={2.5} borderColor={mainColor} indeterminate={true} />
    )
}
