import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, FlatList,
  ActivityIndicator, RefreshControl, Modal, TextInput, Alert, ScrollView, Image
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import {
  collection, getDocs, addDoc, updateDoc, deleteDoc, doc
} from 'firebase/firestore';
import { db } from '../config/firebase';

export default function BarangScreen({ navigation, route }) {
  const [produk, setProduk]     = useState([]);
  const [kategoriList, setKategoriList] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch]     = useState('');

  const [modalForm, setModalForm] = useState(false);
  const [editId, setEditId]       = useState(null);
  const [nama, setNama]           = useState('');
  const [kategori, setKategori]   = useState('');
  const [harga, setHarga]         = useState('');
  const [stok, setStok]           = useState('');
  const [stokMin, setStokMin]     = useState('5');
  const [saving, setSaving]       = useState(false);
  const [modalKritis, setModalKritis] = useState(false);

  const [gambarUri, setGambarUri]       = useState(null);
  const [gambarBase64, setGambarBase64] = useState(null);

  async function loadKategori() {
    try {
      const snapshot = await getDocs(collection(db, 'kategori'));
      const list = snapshot.docs.map(d => d.data().nama_kategori);
      setKategoriList(list);
    } catch (e) {
      console.error('Gagal load kategori:', e);
    }
  }

  async function loadProduk() {
    try {
      const snapshot = await getDocs(collection(db, 'produk'));
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setProduk(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadKategori();
    loadProduk();
  }, []);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      loadKategori();
      loadProduk();
    });
    return unsub;
  }, [navigation]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      if (route?.params?.kritis) {
        setModalKritis(true);
        // Reset params supaya tidak ke-trigger ulang otomatis kalau buka tab manual nanti
        navigation.setParams({ kritis: undefined });
      }
    });
    return unsub;
  }, [navigation, route?.params?.kritis]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadKategori();
    loadProduk();
  }, []);

  const filtered = produk.filter(p =>
    p.nama_produk?.toLowerCase().includes(search.toLowerCase())
  );

  function openTambah() {
    setEditId(null);
    setNama('');
    setKategori(kategoriList[0] || '');
    setHarga('');
    setStok('');
    setStokMin('5');
    setGambarUri(null);
    setGambarBase64(null);
    setModalForm(true);
  }

  function openEdit(item) {
    setEditId(item.id);
    setNama(item.nama_produk);
    setKategori(item.kategori);
    setHarga(String(item.harga_jual));
    setStok(String(item.stock));
    setStokMin(String(item.stock_minimum));
    setGambarUri(item.image_base64 ? `data:image/jpeg;base64,${item.image_base64}` : null);
    setGambarBase64(null);
    setModalForm(true);
  }

  async function pilihGambar() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Izin Diperlukan', 'Aplikasi butuh izin akses galeri untuk pilih foto');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.3,
      base64: true,
    });

    if (!result.canceled) {
      const asset = result.assets[0];
      setGambarUri(asset.uri);
      setGambarBase64(asset.base64);
    }
  }

  async function simpanProduk() {
    if (!nama || !harga) {
      Alert.alert('Gagal', 'Nama dan harga wajib diisi');
      return;
    }

    setSaving(true);
    try {
      const data = {
        nama_produk: nama,
        kategori: kategori,
        harga_jual: parseFloat(harga),
        stock: parseInt(stok) || 0,
        stock_minimum: parseInt(stokMin) || 5,
      };

      if (gambarBase64) {
        data.image_base64 = gambarBase64;
      }

      if (editId) {
        await updateDoc(doc(db, 'produk', editId), data);
      } else {
        await addDoc(collection(db, 'produk'), data);
      }

      setModalForm(false);
      setGambarUri(null);
      setGambarBase64(null);
      loadProduk();
      Alert.alert('Berhasil', editId ? 'Produk diperbarui' : 'Produk ditambahkan');
    } catch (e) {
      Alert.alert('Gagal', e.message);
    } finally {
      setSaving(false);
    }
  }

  async function hapusProduk(item) {
    Alert.alert(
      'Hapus Produk?',
      `Yakin ingin menghapus "${item.nama_produk}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            try {
              const trxSnapshot = await getDocs(collection(db, 'transaksi'));
              const sudahDipakai = trxSnapshot.docs.some(d =>
                d.data().items?.some(i => i.nama_produk === item.nama_produk)
              );

              if (sudahDipakai) {
                Alert.alert('Gagal', 'Produk tidak bisa dihapus karena sudah pernah ditransaksikan');
                return;
              }

              await deleteDoc(doc(db, 'produk', item.id));
              loadProduk();
            } catch (e) {
              Alert.alert('Gagal', e.message);
            }
          },
        },
      ]
    );
  }

  function fmt(n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  }

  const stokKritis = produk
    .filter(p => p.stock <= p.stock_minimum)
    .sort((a, b) => a.stock - b.stock);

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
        <Text style={styles.title}>Barang & Stok</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity style={styles.kategoriButton} onPress={() => navigation.navigate('Kategori')}>
            <Text style={styles.kategoriButtonText}>Kategori</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.addButton} onPress={openTambah}>
            <Text style={styles.addButtonText}>+ Tambah</Text>
          </TouchableOpacity>
        </View>
      </View>

      <TextInput
        style={styles.searchInput}
        placeholder="Cari nama barang..."
        value={search}
        onChangeText={setSearch}
      />

      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: 20 }}
        ListEmptyComponent={<Text style={styles.emptyText}>Tidak ada produk</Text>}
        renderItem={({ item }) => (
          <View style={styles.produkCard}>
            <Image
              source={
                item.image_base64
                  ? { uri: `data:image/jpeg;base64,${item.image_base64}` }
                  : require('../../assets/no-image.png')
              }
              style={styles.thumbnail}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.produkNama}>{item.nama_produk}</Text>
              <Text style={styles.produkKategori}>{item.kategori}</Text>
              <Text style={styles.produkHarga}>{fmt(item.harga_jual)}</Text>
              <Text style={[styles.produkStok, item.stock <= item.stock_minimum && styles.stokKritis]}>
                Stok: {item.stock} / Min: {item.stock_minimum}
              </Text>
            </View>
            <View style={styles.actionCol}>
              <TouchableOpacity style={styles.btnEdit} onPress={() => openEdit(item)}>
                <Text style={styles.btnEditText}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnHapus} onPress={() => hapusProduk(item)}>
                <Text style={styles.btnHapusText}>Hapus</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />

      <Modal visible={modalForm} animationType="slide" transparent onRequestClose={() => setModalForm(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ScrollView>
              <Text style={styles.modalTitle}>{editId ? 'Edit Barang' : 'Tambah Barang'}</Text>

              <TouchableOpacity style={styles.imagePicker} onPress={pilihGambar}>
                {gambarUri ? (
                  <Image source={{ uri: gambarUri }} style={styles.previewImage} />
                ) : (
                  <View style={styles.imagePlaceholder}>
                    <Text style={styles.imagePlaceholderText}>📷</Text>
                    <Text style={styles.imagePlaceholderLabel}>Pilih Foto Produk</Text>
                  </View>
                )}
              </TouchableOpacity>

              <Text style={styles.label}>Nama Barang</Text>
              <TextInput style={styles.input} value={nama} onChangeText={setNama} placeholder="Contoh: Indomie Goreng" />

              <Text style={styles.label}>Kategori</Text>
              <View style={styles.kategoriRow}>
                {kategoriList.map(k => (
                  <TouchableOpacity
                    key={k}
                    style={[styles.kategoriChip, kategori === k && styles.kategoriChipActive]}
                    onPress={() => setKategori(k)}
                  >
                    <Text style={[styles.kategoriChipText, kategori === k && styles.kategoriChipTextActive]}>{k}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Harga Jual (Rp)</Text>
              <TextInput style={styles.input} value={harga} onChangeText={setHarga} keyboardType="numeric" placeholder="0" />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Stok</Text>
                  <TextInput style={styles.input} value={stok} onChangeText={setStok} keyboardType="numeric" placeholder="0" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Min. Stok</Text>
                  <TextInput style={styles.input} value={stokMin} onChangeText={setStokMin} keyboardType="numeric" placeholder="5" />
                </View>
              </View>

              <View style={styles.modalButtons}>
                <TouchableOpacity style={styles.btnBatal} onPress={() => setModalForm(false)} disabled={saving}>
                  <Text>Batal</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btnSimpan} onPress={simpanProduk} disabled={saving}>
                  {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnSimpanText}>Simpan</Text>}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
      {/* MODAL STOK KRITIS */}
      <Modal visible={modalKritis} animationType="fade" transparent onRequestClose={() => setModalKritis(false)}>
        <View style={styles.kritisOverlay}>
          <View style={styles.kritisModalContent}>
            <Text style={styles.kritisTitle}>⚠ Produk Stok Kritis</Text>
            <Text style={styles.kritisSubtitle}>{stokKritis.length} produk perlu diisi ulang</Text>

            <FlatList
              data={stokKritis}
              keyExtractor={item => item.id}
              style={{ maxHeight: 350, marginTop: 12 }}
              ListEmptyComponent={<Text style={styles.emptyText}>Tidak ada produk kritis saat ini 🎉</Text>}
              renderItem={({ item }) => {
                const pct = item.stock_minimum > 0 ? Math.round((item.stock / item.stock_minimum) * 100) : 0;
                return (
                  <View style={styles.kritisItem}>
                    <View style={styles.kritisItemHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.kritisItemNama}>{item.nama_produk}</Text>
                        <Text style={styles.kritisItemKategori}>{item.kategori}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.kritisBtnUpdate}
                        onPress={() => {
                          setModalKritis(false);
                          setTimeout(() => openEdit(item), 300);
                        }}
                      >
                        <Text style={styles.kritisBtnUpdateText}>Update Stok</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.kritisProgressRow}>
                      <View style={styles.kritisProgressBg}>
                        <View style={[styles.kritisProgressFg, { width: `${Math.min(pct, 100)}%` }]} />
                      </View>
                      <Text style={styles.kritisProgressText}>{item.stock} / {item.stock_minimum}</Text>
                    </View>
                  </View>
                );
              }}
            />

            <TouchableOpacity style={styles.btnTutupKritis} onPress={() => setModalKritis(false)}>
              <Text style={styles.btnTutupKritisText}>Tutup</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa', padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#1a1a2e' },
  addButton: { backgroundColor: '#1a56db', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  addButtonText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  kategoriButton: { backgroundColor: '#f0f2f8', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  kategoriButtonText: { color: '#4a5068', fontWeight: '600', fontSize: 13 },
  searchInput: { backgroundColor: '#fff', borderRadius: 8, padding: 12, borderWidth: 1, borderColor: '#e8eaf0' },
  emptyText: { textAlign: 'center', color: '#8a8fa8', marginTop: 60 },
  produkCard: {
    flexDirection: 'row', backgroundColor: '#fff', borderRadius: 10,
    padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#e8eaf0', alignItems: 'center'
  },
  thumbnail: { width: 50, height: 50, borderRadius: 8, marginRight: 12, backgroundColor: '#f0f2f8' },
  produkNama: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },
  produkKategori: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },
  produkHarga: { fontSize: 14, fontWeight: '700', color: '#1a56db', marginTop: 4 },
  produkStok: { fontSize: 12, color: '#8a8fa8', marginTop: 2 },
  stokKritis: { color: '#dc2626', fontWeight: '700' },
  actionCol: { justifyContent: 'center', gap: 6 },
  btnEdit: { backgroundColor: '#eef2ff', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 6 },
  btnEditText: { color: '#1a56db', fontSize: 12, fontWeight: '600' },
  btnHapus: { backgroundColor: '#fee2e2', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 6 },
  btnHapusText: { color: '#dc2626', fontSize: 12, fontWeight: '600' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  kritisOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '85%' },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  label: { fontSize: 12, fontWeight: '600', color: '#4a5068', marginBottom: 6, marginTop: 12 },
  input: { backgroundColor: '#f5f6fa', borderRadius: 8, padding: 12, borderWidth: 1, borderColor: '#e8eaf0', fontSize: 14 },
  kategoriRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  kategoriChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#e8eaf0' },
  kategoriChipActive: { backgroundColor: '#1a56db', borderColor: '#1a56db' },
  kategoriChipText: { fontSize: 12, color: '#4a5068' },
  kategoriChipTextActive: { color: '#fff', fontWeight: '700' },
  modalButtons: { flexDirection: 'row', gap: 10, marginTop: 20, marginBottom: 10 },
  btnBatal: { flex: 1, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: '#e8eaf0', alignItems: 'center' },
  btnSimpan: { flex: 1, padding: 14, borderRadius: 8, backgroundColor: '#1a56db', alignItems: 'center' },
  btnSimpanText: { color: '#fff', fontWeight: '700' },

  imagePicker: { alignItems: 'center', marginBottom: 8 },
  previewImage: { width: 100, height: 100, borderRadius: 12 },
  imagePlaceholder: {
    width: 100, height: 100, borderRadius: 12, backgroundColor: '#f0f2f8',
    justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#e8eaf0', borderStyle: 'dashed'
  },
  imagePlaceholderText: { fontSize: 28 },
  imagePlaceholderLabel: { fontSize: 10, color: '#8a8fa8', marginTop: 4 },
  kritisModalContent: {
    backgroundColor: '#fff', borderRadius: 20, padding: 20, width: '88%', maxWidth: 360,
  },
  kritisTitle: { fontSize: 17, fontWeight: '700', color: '#1a1a2e' },
  kritisSubtitle: { fontSize: 12, color: '#8a8fa8', marginTop: 4 },
  kritisItem: {
    backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fcd34d',
    borderRadius: 10, padding: 12, marginBottom: 8,
  },
  kritisItemHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  kritisItemNama: { fontSize: 13, fontWeight: '700', color: '#1a1a2e' },
  kritisItemKategori: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },
  kritisBtnUpdate: { backgroundColor: '#1a56db', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  kritisBtnUpdateText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  kritisProgressRow: { flexDirection: 'row', alignItems: 'center' },
  kritisProgressBg: { flex: 1, height: 6, backgroundColor: '#fde68a', borderRadius: 99 },
  kritisProgressFg: { height: '100%', backgroundColor: '#dc2626', borderRadius: 99 },
  kritisProgressText: { fontSize: 11, color: '#dc2626', fontWeight: '700' },
  btnTutupKritis: { backgroundColor: '#f0f2f8', paddingVertical: 12, borderRadius: 10, alignItems: 'center', marginTop: 14 },
  btnTutupKritisText: { color: '#4a5068', fontWeight: '600' },
});