import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signOut } from 'firebase/auth';
import { auth } from '../config/firebase';

export default function ProfilScreen() {
  async function handleLogout() {
    await signOut(auth);
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>
          {auth.currentUser?.email?.[0]?.toUpperCase() || 'A'}
        </Text>
      </View>
      <Text style={styles.email}>{auth.currentUser?.email}</Text>
      <Text style={styles.role}>Super Admin</Text>

      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', backgroundColor: '#f5f6fa', paddingTop: 60 },
  avatar: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: '#1a56db',
    justifyContent: 'center', alignItems: 'center', marginBottom: 16
  },
  avatarText: { color: '#fff', fontSize: 32, fontWeight: '700' },
  email: { fontSize: 16, fontWeight: '600', color: '#1a1a2e' },
  role: { fontSize: 13, color: '#8a8fa8', marginBottom: 32 },
  logoutBtn: {
    backgroundColor: '#dc2626', paddingHorizontal: 32, paddingVertical: 14,
    borderRadius: 10
  },
  logoutText: { color: '#fff', fontWeight: '700' },
});