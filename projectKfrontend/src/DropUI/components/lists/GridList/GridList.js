import React from "react";
import { ActivityIndicator, FlatList, RefreshControl } from "react-native";
import { MasonryFlashList } from "@shopify/flash-list";
import { RView } from "../../RView";
import { GridSkeleton } from "./GridSkeleton";

const renderComponent = (Component) => {
  if (!Component) return null;
  return typeof Component === "function" ? <Component /> : Component;
};

export const GridList = ({
  data = [],
  renderItem,
  keyExtractor,
  isInitialLoading = false,
  isRefreshing = false,
  isFetchingMore = false,
  onRefresh,
  onEndReached,
  ListEmptyComponent,
  ListFooterComponent,
  skeletonComponent,
  listConfig = {},
  ...rest
}) => {
  const ListComponent = listConfig?.ListComponent || MasonryFlashList;
  const SkeletonComponent = skeletonComponent || GridSkeleton;
  const columns = listConfig?.columns || listConfig?.numColumns || 2;
  const spacing = listConfig?.spacing ?? 8;
  const contentContainerStyle = [
    listConfig?.contentContainerStyle,
    { gap: spacing },
  ];

  if (isInitialLoading) {
    return (
      <SkeletonComponent
        itemCount={listConfig?.skeletonCount}
        listConfig={listConfig}
      />
    );
  }

  const defaultFooter = (
    <RView itemsCenter py="sm">
      <ActivityIndicator />
    </RView>
  );

  const footerComponent = (isFetchingMore || isInitialLoading)
    ? ListFooterComponent || defaultFooter
    : ListFooterComponent;

  const refreshControl = onRefresh ? (
    <RefreshControl
      refreshing={!!isRefreshing}
      onRefresh={onRefresh}
      {...listConfig?.refreshControlProps}
    />
  ) : undefined;

  return (
    <ListComponent
      data={data}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      numColumns={columns}
      onEndReached={onEndReached}
      contentContainerStyle={contentContainerStyle}
      columnWrapperStyle={columns > 1 ? { gap: spacing } : undefined}
      refreshControl={refreshControl}
      refreshing={!!isRefreshing}
      ListFooterComponent={footerComponent}
      ListEmptyComponent={ListEmptyComponent}
      {...rest}
    />
  );
};
