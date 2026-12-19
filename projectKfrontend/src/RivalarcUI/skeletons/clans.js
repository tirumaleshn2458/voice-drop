import React from 'react'
import Skeleton from 'react-native-reanimated-skeleton'
import { useTheme } from '../../customStyles/main'
import { width } from '../../constants'

const clanSkeletonValues = {
    flexDirection: 'row', alignItems: 'center', gap: 10,                                                 
    children: [
        {
            width: width*0.25, height: width*0.25, borderRadius: 100
        },
        {
            gap: 5,
            children: [
                {
                    height: 20, width: width*0.5
                },
                {
                    height: 20, width: width*0.2
                },
                {
                    height: 20, width: width*0.25
                }
            ]
        }
    ]
}

export const SkeletonMainComponent = ({layout, justifyContent = ''}) => {
    const {mainBgColor, mainIconAdjColor, themeColors} = useTheme()
    return (
        <Skeleton
            containerStyle={{ width: width, backgroundColor: mainBgColor, height: '100%', alignItems: 'center', justifyContent: justifyContent, gap: 10, padding: 20 }}
            highlightColor={themeColors?.bgElevated || mainIconAdjColor(170)}
            boneColor={themeColors?.bgContainer || mainIconAdjColor(200)}
            isLoading={true}
            duration={1500}
            animationDirection='horizontalRight'
            layout={layout}
        />
    )
}

export const ClansSkeletonMain = () => {
    return <SkeletonMainComponent 
        layout={[
            {
                gap: 10,
                children: [
                    clanSkeletonValues,
                    clanSkeletonValues,
                    clanSkeletonValues,
                    clanSkeletonValues,
                    clanSkeletonValues
                ]
            }
        ]}
    />
}

export const ClanSkeletonCore = () => {
    const {mainBgColor, mainIconAdjColor} = useTheme()
    return  (
        <SkeletonMainComponent layout={
            [
                {
                    gap: 10,
                    width: width,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    children: [
                        {
                            height: width*0.25, width: width*0.25, borderRadius: 100
                        },
                        {
                            gap: 5,
                            children: [
                                {
                                    height: 20, width: width*0.6
                                },
                                {
                                    height: 20, width: width*0.25
                                },
                                {
                                    gap: 10, 
                                    flexDirection: 'row',
                                    marginTop: 20, 
                                    children: [
                                        {
                                            width: width*0.25, height: width*0.1
                                        },
                                        {
                                            width: width*0.25, height: width*0.1
                                        }
                                    ]
                                }
                            ]
                        }                        
                    ]                    
                }                
            ]
        }/>
    )
}


export const ClanSkeletonTournament = () => {
    return  (
        <SkeletonMainComponent layout={
            [
                {
                    gap: 10,
                    children: [
                        {
                            height: 20, width: width*0.7
                        },
                        {
                            height: 20, width: width*0.7
                        },
                        {
                            height: 20, width: width*0.7
                        },
                        {
                            height: 20, width: width*0.7
                        },
                        {
                            height: 20, width: width*0.7
                        }
                    ]
                }               
            ]
        }/>
    )   
}
