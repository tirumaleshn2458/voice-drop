import React from "react";
import { ActivityIndicator, FlatList, RefreshControl } from "react-native";
import { RView } from "../../RView";
import { OneColumnSkeleton } from "./OneColumnSkeleton";

const renderComponent = (Component) => {
  if (!Component) return null;
  return typeof Component === "function" ? <Component /> : Component;
};

export const OneColumnList = ({
  data = [],
  renderItem,
  keyExtractor,
  isInitialLoading = false,
  isRefreshing = false,
  isFetchingMore = false,
  onRefresh,
  onEndReached,
  listRef,
  ListEmptyComponent,
  ListFooterComponent,
  skeletonComponent,
  listConfig = {},
  ...rest
}) => {
  const ListComponent = listConfig?.ListComponent || FlatList;
  const SkeletonComponent = skeletonComponent || OneColumnSkeleton;
  const hasData = Array.isArray(data) && data.length > 0;
  const shouldStretch = listConfig?.stretchContent !== false;
  const contentContainerStyles = [
    ...(shouldStretch ? [{ flexGrow: 1 }] : []),
    listConfig?.contentContainerStyle,
    listConfig?.spacing ? { gap: listConfig.spacing } : null,
  ];

  if (isInitialLoading) {
    return (
      <SkeletonComponent
        itemCount={listConfig?.skeletonCount}
        listConfig={listConfig}
      />
    );
  }

  const refreshControl = onRefresh ? (
    <RefreshControl
      refreshing={!!isRefreshing}
      onRefresh={onRefresh}
      {...listConfig?.refreshControlProps}
    />
  ) : undefined;

  if (!hasData) {
    if (!onRefresh) {
      return renderComponent(ListEmptyComponent);
    }

    return (
      <ListComponent
        ref={listRef}
        data={[]}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        contentContainerStyle={contentContainerStyles}
        refreshControl={refreshControl}
        refreshing={!!isRefreshing}
        ListEmptyComponent={ListEmptyComponent}
        {...rest}
      />
    );
  }

  const defaultFooter = (
    <RView itemsCenter py="sm">
      <ActivityIndicator />
    </RView>
  );

  const footerComponent = isFetchingMore
    ? ListFooterComponent || defaultFooter
    : ListFooterComponent;

  return (
    <ListComponent
      ref={listRef}
      data={data}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      onEndReached={onEndReached}
      contentContainerStyle={contentContainerStyles}
      refreshControl={refreshControl}
      refreshing={!!isRefreshing}
      ListFooterComponent={footerComponent}
      {...rest}
    />
  );
};
