import { height, width } from '../../constants';
import { View } from 'react-native';
import { SkeletonMainComponent } from './clans';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RView } from '../components/RView';
import { SkeletonCircle, SkeletonText } from './primitives';

const FollowerSkeleton = {
  flexDirection: 'row', alignItems: 'center', width: width, justifyContent: 'flex-start', paddingLeft: 10, children: [
  {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    children: [
    {
      height: 45, width: 45, borderRadius: 100
    },
    {
      height: 15, width: width * 0.45
    }]

  }]


};

export const ProfileSkeleton = () => {
  const insets = useSafeAreaInsets();

  return (
    <RView





      gap="lg"
      itemsCenter flex={1} pt={insets.top} px={16}>
      
      <SkeletonCircle size={width * 0.2} animated={false} />
      <SkeletonText width={width * 0.5} height={20} radius={10} animated={false} />
      <SkeletonText width={width * 0.8} height={15} radius={8} animated={false} />
      <SkeletonText width={width * 0.8} height={15} radius={8} animated={false} />
    </RView>);

};


export const FollowersSkeleton = () => {
  const insets = useSafeAreaInsets();
  return (
    <View style={[{ flex: 1, justifyContent: 'center', marginTop: insets.top }]}>
            <SkeletonMainComponent
        layout={
        [
        FollowerSkeleton,
        FollowerSkeleton,
        FollowerSkeleton,
        FollowerSkeleton,
        FollowerSkeleton,
        FollowerSkeleton,
        FollowerSkeleton,
        FollowerSkeleton,
        FollowerSkeleton,
        FollowerSkeleton,
        FollowerSkeleton,
        FollowerSkeleton]

        } />
      
        </View>);

};