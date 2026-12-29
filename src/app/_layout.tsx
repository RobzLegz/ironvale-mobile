// localStorage must exist before the shared storage module is used.
import 'expo-sqlite/localStorage/install';
import {useEffect} from 'react';
import {Stack} from 'expo-router';
import {StatusBar} from 'expo-status-bar';
import * as ScreenOrientation from 'expo-screen-orientation';

export default function Layout() {
  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
  }, []);
  return (
    <>
      <StatusBar hidden />
      <Stack screenOptions={{headerShown: false, animation: 'fade', contentStyle: {backgroundColor: '#0c0a08'}}} />
    </>
  );
}
