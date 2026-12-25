// An empty app that only opens the store connection, to prove that the payment library compiles and starts.
import { registerRootComponent } from 'expo';
import { initConnection, getAvailablePurchases, fetchProducts } from 'expo-iap';
import { createElement, useEffect, useState } from 'react';
import { Text } from 'react-native';
registerRootComponent(function App() {
  const [s, set] = useState('starting');
  useEffect(() => { (async () => { await initConnection(); await Promise.all([getAvailablePurchases(), fetchProducts({ skus: ['none'], type: 'in-app' })]); return 'store answered'; })().catch(e => 'store refused: ' + (e?.code ?? e)).then(x => { set(x); console.log('IAPCHECK ' + x); }); }, []);
  return createElement(Text, { style: { marginTop: 120, fontSize: 24 } }, 'IapCheck: ' + s);
});
