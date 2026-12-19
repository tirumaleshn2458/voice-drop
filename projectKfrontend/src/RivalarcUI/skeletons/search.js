import { View } from 'react-native'
import { SkeletonMainComponent } from './clans'
import { insetsMain } from '../features/utils/insets'

const TrendingHashtagSkeleton = {
    key: 'trendingHashtags', width: '100%', marginTop: 10, gap: 10, children: [
        {
            key: 't1', width: '80%', height: 20
        },
        {
            key: 'f1', width: '50%', height: 20
        }
    ]
}

const MainTextSkeleton = {
    key: 'mainTextBar', width: '60%', height: 20, marginTop: 10,                        
}

const TournamentSkeleton = {
    key: 't1', gap: 10, children: [
        {
            height: 100, width: 200
        },
        {
            flexDirection: 'row', alignItems: 'center', gap: 5, children: [
                {
                    height: 40, width: 40, borderRadius: 100
                },
                {
                    gap: 5,
                    children: [
                        {
                            height: 20, width: 150
                        },
                        {
                            height: 20, width: 100
                        }
                    ]
                }
            ]
        }
    ]
}

export const SearchInitialSkeleton = () => {    
    return (
        <View style = {[{justifyContent: 'center'}]}>
            <SkeletonMainComponent 
                layout={
                    [                        
                        TrendingHashtagSkeleton,
                        TrendingHashtagSkeleton,
                        TrendingHashtagSkeleton,
                        TrendingHashtagSkeleton,
                        TrendingHashtagSkeleton,
                        MainTextSkeleton,
                        {
                            key: 'tounamentDisplay', flexDirection: 'row', gap: 10, overflow: 'hidden', children: [
                                TournamentSkeleton,
                                TournamentSkeleton,
                                TournamentSkeleton
                            ]
                        }                                     
                    ]
                }
            />
        </View>
    )
}


export const SearchSectionSkeleton = () => {    
    return (
        <View style = {[{justifyContent: 'flex-start'}]}>
            <SkeletonMainComponent 
                layout={
                    [
                        TrendingHashtagSkeleton,
                        TrendingHashtagSkeleton,
                        TrendingHashtagSkeleton,
                        TrendingHashtagSkeleton,
                        TrendingHashtagSkeleton,
                        TrendingHashtagSkeleton,                                                            
                    ]
                }
            />
        </View>
    )
}
