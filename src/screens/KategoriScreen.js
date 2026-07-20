import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, FlatList,
  ActivityIndicator, RefreshControl, Modal, TextInput, Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc, doc
} from 'firebase/firestore';
import { db } from '../config/firebase';

export default function KategoriScreen() {
  const [kategori, setKategori] = useState([]);
  const [produk, setProduk]     = useState([]);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalForm, setModalForm] = useState(false);
  const [editId, setEditId]       = useState(null);
  const [nama, setNama]           = useState('');
  const [saving, setSaving]       = useState(false);

  async function loadData() {
    try {
      const [katSnap, produkSnap] = await Promise.all([
        getDocs(collection(db, 'kategori')),
        getDocs(collection(db, 'produk')),
      ]);
      setKategori(katSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      setProduk(produkSnap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { loadData(); }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, []);

  function openTambah() {
    setEditId(null);
    setNama('');
    setModalForm(true);
  }

  function openEdit(item) {
    setEditId(item.id);
    setNama(item.nama_kategori);
    setModalForm(true);
  }

  async function simpanKategori() {
    if (!nama.trim()) {
      Alert.alert('Gagal', 'Nama kategori wajib diisi');
      return;
    }

    // Cek duplikat
    const duplikat = kategori.some(k =>
      k.nama_kategori.toLowerCase() === nama.trim().toLowerCase() && k.id !== editId
    );
    if (duplikat) {
      Alert.alert('Gagal', 'Kategori sudah ada');
      return;
    }

    setSaving(true);
    try {
      if (editId) {
        await updateDoc(doc(db, 'kategori', editId), { nama_kategori: nama.trim() });
      } else {
        await addDoc(collection(db, 'kategori'), { nama_kategori: nama.trim() });
      }
      setModalForm(false);
      loadData();
    } catch (e) {
      Alert.alert('Gagal', e.message);
    } finally {
      setSaving(false);
    }
  }

  function hapusKategori(item) {
    const dipakai = produk.filter(p => p.kategori === item.nama_kategori).length;

    if (dipakai > 0) {
      Alert.alert('Gagal', `Kategori tidak bisa dihapus karena masih digunakan oleh ${dipakai} produk`);
      return;
    }

    Alert.alert(
      'Hapus Kategori?',
      `Yakin ingin menghapus "${item.nama_kategori}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, 'kategori', item.id));
              loadData();
            } catch (e) {
              Alert.alert('Gagal', e.message);
            }
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#1a56db" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Kelola Kategori</Text>
        <TouchableOpacity style={styles.addButton} onPress={openTambah}>
          <Text style={styles.addButtonText}>+ Tambah</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={kategori}
        keyExtractor={item => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: 20 }}
        ListEmptyComponent={<Text style={styles.emptyText}>Belum ada kategori</Text>}
        renderItem={({ item }) => {
          const jumlahProduk = produk.filter(p => p.kategori === item.nama_kategori).length;
          return (
            <View style={styles.katCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.katNama}>{item.nama_kategori}</Text>
                <Text style={styles.katSub}>{jumlahProduk} produk</Text>
              </View>
              <View style={styles.actionRow}>
                <TouchableOpacity style={styles.btnEdit} onPress={() => openEdit(item)}>
                  <Text style={styles.btnEditText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnHapus} onPress={() => hapusKategori(item)}>
                  <Text style={styles.btnHapusText}>Hapus</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />

      <Modal visible={modalForm} animationType="slide" transparent onRequestClose={() => setModalForm(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{editId ? 'Edit Kategori' : 'Tambah Kategori'}</Text>

            <TextInput
              style={styles.input}
              value={nama}
              onChangeText={setNama}
              placeholder="Nama kategori baru..."
              autoFocus
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.btnBatal} onPress={() => setModalForm(false)} disabled={saving}>
                <Text>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnSimpan} onPress={simpanKategori} disabled={saving}>
                {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnSimpanText}>Simpan</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa', padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: '#1a1a2e' },
  addButton: { backgroundColor: '#1a56db', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  addButtonText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  emptyText: { textAlign: 'center', color: '#8a8fa8', marginTop: 60 },
  katCard: {
    flexDirection: 'row', backgroundColor: '#fff', borderRadius: 10,
    padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#e8eaf0', alignItems: 'center'
  },
  katNama: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },
  katSub: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 6 },
  btnEdit: { backgroundColor: '#eef2ff', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 6 },
  btnEditText: { color: '#1a56db', fontSize: 12, fontWeight: '600' },
  btnHapus: { backgroundColor: '#fee2e2', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 6 },
  btnHapusText: { color: '#dc2626', fontSize: 12, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 16 },
  input: { backgroundColor: '#f5f6fa', borderRadius: 8, padding: 12, borderWidth: 1, borderColor: '#e8eaf0', fontSize: 14 },
  modalButtons: { flexDirection: 'row', gap: 10, marginTop: 20, marginBottom: 10 },
  btnBatal: { flex: 1, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: '#e8eaf0', alignItems: 'center' },
  btnSimpan: { flex: 1, padding: 14, borderRadius: 8, backgroundColor: '#1a56db', alignItems: 'center' },
  btnSimpanText: { color: '#fff', fontWeight: '700' },
});