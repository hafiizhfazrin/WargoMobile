// src/screens/KasirScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  FlatList, ActivityIndicator, RefreshControl, Alert, Modal, TextInput, Image, ScrollView
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import StrukModal from '../components/StrukModal';
import { collection, getDocs, doc, runTransaction, addDoc, Timestamp } from 'firebase/firestore';
import { db, auth } from '../config/firebase';

export default function KasirScreen({ navigation }) {
  const [produk, setProduk]       = useState([]);
  const [cart, setCart]           = useState([]);
  const [search, setSearch]       = useState('');
  const [filterKategori, setFilterKategori] = useState('Semua');
  const [kategoriFilterList, setKategoriFilterList] = useState(['Semua']);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalBayar, setModalBayar] = useState(false);
  const [uangBayar, setUangBayar]   = useState('');
  const [processing, setProcessing] = useState(false);
  const [modalStruk, setModalStruk] = useState(false);
  const [strukData, setStrukData] = useState(null);

  const [modalDetail, setModalDetail] = useState(false);
  const [produkDetail, setProdukDetail] = useState(null);

  const [isBestSeller, setIsBestSeller] = useState(false);
  const [produkBestSeller, setProdukBestSeller] = useState([]);

  async function loadKategoriList() {
    try {
      const snapshot = await getDocs(collection(db, 'kategori'));
      const list = snapshot.docs.map(d => d.data().nama_kategori);
      setKategoriFilterList(['Semua', ...list]);
    } catch (e) {
      console.error(e);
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

  async function loadBestSeller() {
    try {
      const trxSnapshot = await getDocs(collection(db, 'transaksi'));
      const map = {};

      trxSnapshot.docs.forEach(d => {
        (d.data().items || []).forEach(item => {
          if (!map[item.nama_produk]) map[item.nama_produk] = 0;
          map[item.nama_produk] += item.jumlah;
        });
      });

      const top10Nama = Object.entries(map)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([nama]) => nama);

      const top10Produk = top10Nama
        .map(nama => produk.find(p => p.nama_produk === nama))
        .filter(p => p);

      setProdukBestSeller(top10Produk);
    } catch (e) {
      console.error('Gagal load best seller:', e);
    }
  }

  useEffect(() => {
    loadKategoriList();
    loadProduk();
  }, []);

  useEffect(() => {
    const unsub = navigation.addListener('focus', () => {
      loadKategoriList();
      loadProduk();
    });
    return unsub;
  }, [navigation]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadKategoriList();
    loadProduk();
    if (isBestSeller) loadBestSeller();
  }, [isBestSeller]);

  function pilihFilter(k) {
    if (k === 'Best Seller') {
      setIsBestSeller(true);
      setFilterKategori('Best Seller');
      loadBestSeller();
    } else {
      setIsBestSeller(false);
      setFilterKategori(k);
    }
  }

  function openDetail(item) {
    setProdukDetail(item);
    setModalDetail(true);
  }

  function addToCart(item) {
    if (item.stock <= 0) {
      Alert.alert('Stok Habis', 'Produk ini sedang tidak tersedia');
      return;
    }
    setCart(prev => {
      const exist = prev.find(c => c.id === item.id);
      if (exist) {
        if (exist.qty >= item.stock) {
          Alert.alert('Stok Tidak Cukup', `Stok tersisa: ${item.stock}`);
          return prev;
        }
        return prev.map(c => c.id === item.id ? { ...c, qty: c.qty + 1 } : c);
      }
      return [...prev, { id: item.id, nama_produk: item.nama_produk, harga_jual: item.harga_jual, qty: 1 }];
    });
  }

  function changeQty(id, delta) {
    setCart(prev => {
      const updated = prev.map(c => c.id === id ? { ...c, qty: c.qty + delta } : c);
      return updated.filter(c => c.qty > 0);
    });
  }

  const total = cart.reduce((s, c) => s + c.harga_jual * c.qty, 0);
  const bayar = parseInt(uangBayar) || 0;
  const kembalian = bayar - total;

  async function prosesBayar() {
    if (cart.length === 0) {
      Alert.alert('Gagal', 'Keranjang masih kosong');
      return;
    }
    if (total <= 0) {
      Alert.alert('Gagal', 'Total transaksi tidak valid');
      return;
    }
    if (bayar < total) {
      Alert.alert('Gagal', 'Jumlah bayar kurang dari total');
      return;
    }

    setProcessing(true);
    try {
      await runTransaction(db, async (transaction) => {
        const snapshots = [];
        for (const item of cart) {
          const ref = doc(db, 'produk', item.id);
          const snap = await transaction.get(ref);
          if (!snap.exists() || snap.data().stock < item.qty) {
            throw new Error(`Stok ${item.nama_produk} tidak cukup`);
          }
          snapshots.push({ ref, snap, item });
        }
        for (const { ref, snap, item } of snapshots) {
          transaction.update(ref, { stock: snap.data().stock - item.qty });
        }
      });

      const noData = 'TRX-' + Date.now();
      const itemsData = cart.map(c => ({
        nama_produk: c.nama_produk,
        jumlah: c.qty,
        harga_satuan: c.harga_jual,
        subtotal: c.harga_jual * c.qty
      }));
      const tanggalNow = Timestamp.now();

      await addDoc(collection(db, 'transaksi'), {
        no_data: noData,
        total_harga: total,
        uang_bayar: bayar,
        kembalian: kembalian,
        tanggal: tanggalNow,
        kasir: auth.currentUser?.email,
        items: itemsData
      });

      setStrukData({
        no_data: noData,
        total_harga: total,
        uang_bayar: bayar,
        kembalian: kembalian,
        tanggal: tanggalNow,
        kasir: auth.currentUser?.email,
        items: itemsData
      });

      setCart([]);
      setUangBayar('');
      setModalBayar(false);
      setModalStruk(true);
      loadProduk();
      if (isBestSeller) loadBestSeller();
    } catch (e) {
      Alert.alert('Gagal', e.message || 'Terjadi kesalahan');
    } finally {
      setProcessing(false);
    }
  }

  const baseFiltered = isBestSeller
    ? produkBestSeller
    : produk.filter(p => filterKategori === 'Semua' || p.kategori === filterKategori);

  const filteredProduk = baseFiltered.filter(p =>
    p.nama_produk?.toLowerCase().includes(search.toLowerCase())
  );

  function fmtRp(n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  }

  const kategoriLain = kategoriFilterList.filter(k => k !== 'Semua' && k !== 'Lainnya');
  const adaLainnya   = kategoriFilterList.includes('Lainnya');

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
        <View style={styles.logoCircle}>
          <Text style={styles.logoEmoji}>🛒</Text>
        </View>
        <Text style={styles.headerTitle}>WarGo</Text>
      </View>

      <View style={styles.searchWrap}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search Product"
          placeholderTextColor="#9aa0b4"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <View style={{ marginBottom: 16 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.filterRow}>
            <TouchableOpacity
              style={[styles.filterChip, filterKategori === 'Semua' && styles.filterChipActive]}
              onPress={() => pilihFilter('Semua')}
            >
              <Text style={[styles.filterChipText, filterKategori === 'Semua' && styles.filterChipTextActive]}>
                Semua
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.filterChip, styles.filterChipBestSeller, filterKategori === 'Best Seller' && styles.filterChipActive]}
              onPress={() => pilihFilter('Best Seller')}
            >
              <Text style={[styles.filterChipText, filterKategori === 'Best Seller' && styles.filterChipTextActive]}>
                ⭐ Best Seller
              </Text>
            </TouchableOpacity>

            {kategoriLain.map(k => (
              <TouchableOpacity
                key={k}
                style={[styles.filterChip, filterKategori === k && styles.filterChipActive]}
                onPress={() => pilihFilter(k)}
              >
                <Text style={[styles.filterChipText, filterKategori === k && styles.filterChipTextActive]}>{k}</Text>
              </TouchableOpacity>
            ))}

            {adaLainnya && (
              <TouchableOpacity
                style={[styles.filterChip, filterKategori === 'Lainnya' && styles.filterChipActive]}
                onPress={() => pilihFilter('Lainnya')}
              >
                <Text style={[styles.filterChipText, filterKategori === 'Lainnya' && styles.filterChipTextActive]}>
                  Lainnya
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </View>

      <FlatList
        data={
          filteredProduk.length % 2 !== 0
            ? [...filteredProduk, { id: 'placeholder', isPlaceholder: true }]
            : filteredProduk
        }
        keyExtractor={item => item.id}
        numColumns={2}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ paddingBottom: 100 }}
        columnWrapperStyle={{ gap: 14 }}
        ListEmptyComponent={<Text style={styles.emptyText}>Produk tidak ditemukan</Text>}
        renderItem={({ item }) => {
          if (item.isPlaceholder) {
            return <View style={[styles.produkCard, { backgroundColor: 'transparent', borderWidth: 0 }]} />;
          }

          return (
            <TouchableOpacity
              style={[styles.produkCard, item.stock <= 0 && styles.produkCardDisabled]}
              onPress={() => openDetail(item)}
              activeOpacity={0.8}
            >
              <View style={styles.produkImageWrap}>
                <Image
                  source={
                    item.image_base64
                      ? { uri: `data:image/jpeg;base64,${item.image_base64}` }
                      : require('../../assets/no-image.png')
                  }
                  style={styles.produkImage}
                  resizeMode="cover"
                />
              </View>
              <View style={styles.produkInfo}>
                <Text style={styles.produkNama} numberOfLines={1}>{item.nama_produk}</Text>
                <Text style={styles.produkSub}>Stok: {item.stock}</Text>
                <View style={styles.produkBottomRow}>
                  <Text style={styles.produkHarga}>{fmtRp(item.harga_jual)}</Text>
                  <TouchableOpacity
                    style={styles.addBtn}
                    onPress={(e) => { e.stopPropagation(); addToCart(item); }}
                    disabled={item.stock <= 0}
                  >
                    <Text style={styles.addBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {cart.length > 0 && (
        <TouchableOpacity style={styles.floatingCart} onPress={() => setModalBayar(true)}>
          <Text style={styles.floatingCartIcon}>🛒</Text>
          <View style={styles.cartBadge}>
            <Text style={styles.cartBadgeText}>{cart.reduce((s, c) => s + c.qty, 0)}</Text>
          </View>
        </TouchableOpacity>
      )}

      <Modal visible={modalDetail} animationType="fade" transparent onRequestClose={() => setModalDetail(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.detailModalContent}>
            {produkDetail && (
              <>
                <View style={styles.detailImageWrap}>
                  <Image
                    source={
                      produkDetail.image_base64
                        ? { uri: `data:image/jpeg;base64,${produkDetail.image_base64}` }
                        : require('../../assets/no-image.png')
                    }
                    style={styles.detailImage}
                    resizeMode="contain"
                  />
                </View>

                <Text style={styles.detailNama}>{produkDetail.nama_produk}</Text>
                <View style={styles.detailKategoriPill}>
                  <Text style={styles.detailKategoriText}>{produkDetail.kategori}</Text>
                </View>

                <Text style={styles.detailHarga}>{fmtRp(produkDetail.harga_jual)}</Text>
                <Text style={[styles.detailStok, produkDetail.stock <= produkDetail.stock_minimum && { color: '#dc2626' }]}>
                  Stok tersedia: {produkDetail.stock}
                </Text>

                <View style={styles.detailButtons}>
                  <TouchableOpacity style={styles.btnBatalDetail} onPress={() => setModalDetail(false)}>
                    <Text style={styles.btnBatalDetailText}>Tutup</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btnSimpanDetail, produkDetail.stock <= 0 && styles.btnSimpanDetailDisabled]}
                    onPress={() => {
                      addToCart(produkDetail);
                      setModalDetail(false);
                    }}
                    disabled={produkDetail.stock <= 0}
                  >
                    <Text style={styles.btnSimpanDetailText}>
                      {produkDetail.stock <= 0 ? 'Stok Habis' : 'Tambah ke Keranjang'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={modalBayar} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Detail Transaksi</Text>

            <FlatList
              data={cart}
              keyExtractor={item => item.id}
              style={{ maxHeight: 200 }}
              renderItem={({ item }) => (
                <View style={styles.cartItem}>
                  <Text style={{ flex: 1, fontSize: 13 }}>{item.nama_produk}</Text>
                  <TouchableOpacity onPress={() => changeQty(item.id, -1)} style={styles.qtyBtn}>
                    <Text>-</Text>
                  </TouchableOpacity>
                  <Text style={{ marginHorizontal: 8 }}>{item.qty}</Text>
                  <TouchableOpacity onPress={() => changeQty(item.id, 1)} style={styles.qtyBtn}>
                    <Text>+</Text>
                  </TouchableOpacity>
                  <Text style={{ width: 80, textAlign: 'right', fontSize: 13 }}>
                    {fmtRp(item.harga_jual * item.qty)}
                  </Text>
                </View>
              )}
            />

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalValue}>{fmtRp(total)}</Text>
            </View>

            <TextInput
              style={styles.bayarInput}
              placeholder="Jumlah bayar"
              keyboardType="numeric"
              value={uangBayar}
              onChangeText={setUangBayar}
            />

            <View style={styles.quickAmountRow}>
              {[5000, 10000, 20000, 50000, 100000].map(nominal => (
                <TouchableOpacity
                  key={nominal}
                  style={styles.quickAmountBtn}
                  onPress={() => setUangBayar(String(nominal))}
                >
                  <Text style={styles.quickAmountText}>Rp {nominal.toLocaleString('id-ID')}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {bayar > 0 && (
              <Text style={[styles.kembalianText, kembalian < 0 && { color: '#dc2626' }]}>
                Kembalian: {fmtRp(kembalian)}
              </Text>
            )}

            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.btnBatal} onPress={() => setModalBayar(false)} disabled={processing}>
                <Text>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnSimpan} onPress={prosesBayar} disabled={processing}>
                {processing ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnSimpanText}>Simpan</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <StrukModal
        visible={modalStruk}
        onClose={() => setModalStruk(false)}
        transaksi={strukData}
      />

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },

  header: { alignItems: 'center', marginTop: 8, marginBottom: 16 },
  logoCircle: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: '#1a56db',
    justifyContent: 'center', alignItems: 'center', marginBottom: 6,
  },
  logoEmoji: { fontSize: 20 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#1a1a2e' },

  searchWrap: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#f0f1f5',
    borderRadius: 14, paddingHorizontal: 14, height: 46, marginBottom: 14,
  },
  searchIcon: { fontSize: 14, marginRight: 8, color: '#9aa0b4' },
  searchInput: { flex: 1, fontSize: 14, color: '#1a1a2e' },

  filterRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#f0f1f5',
    justifyContent: 'center',
  },
  filterChipActive: { backgroundColor: '#1a56db' },
  filterChipText: { fontSize: 13, color: '#5a6070', fontWeight: '600' },
  filterChipTextActive: { color: '#fff' },
  filterChipBestSeller: { backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fdba74' },

  emptyText: { textAlign: 'center', color: '#9aa0b4', marginTop: 60 },

  produkCard: {
    flex: 1, backgroundColor: '#fff', borderRadius: 16, marginBottom: 14,
    borderWidth: 1, borderColor: '#eef0f5', overflow: 'hidden',
  },
  produkCardDisabled: { opacity: 0.5 },
  produkImageWrap: { width: '100%', height: 110, backgroundColor: '#f5f6fa' },
  produkImage: { width: '100%', height: '100%' },
  produkInfo: { padding: 12 },
  produkNama: { fontSize: 13, fontWeight: '700', color: '#1a1a2e', marginBottom: 2 },
  produkSub: { fontSize: 11, color: '#9aa0b4', marginBottom: 8 },
  produkBottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  produkHarga: { fontSize: 13, fontWeight: '700', color: '#1a1a2e' },
  addBtn: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: '#1a56db',
    justifyContent: 'center', alignItems: 'center',
  },
  addBtnText: { color: '#fff', fontSize: 16, fontWeight: '700', lineHeight: 18 },

  floatingCart: {
    position: 'absolute', right: 20, bottom: 24,
    width: 56, height: 56, borderRadius: 28, backgroundColor: '#1a56db',
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  floatingCartIcon: { fontSize: 22 },
  cartBadge: {
    position: 'absolute', top: -4, right: -4, backgroundColor: '#dc2626',
    borderRadius: 10, minWidth: 20, height: 20, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 4,
  },
  cartBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },

  detailModalContent: {
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingVertical: 24,
    paddingHorizontal: 20,
    width: '82%',
    maxWidth: 320,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  detailImageWrap: {
    width: 110,
    height: 110,
    borderRadius: 18,
    backgroundColor: '#f5f6fa',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    alignSelf: 'center',
  },
  detailImage: { width: '70%', height: '70%' },
  detailNama: { fontSize: 16, fontWeight: '700', color: '#1a1a2e', textAlign: 'center' },
  detailKategoriPill: {
    backgroundColor: '#f0f2f8', paddingHorizontal: 10, paddingVertical: 3,
    borderRadius: 12, marginTop: 6, marginBottom: 14,
  },
  detailKategoriText: { fontSize: 11, color: '#4a5068', fontWeight: '600' },
  detailHarga: { fontSize: 22, fontWeight: '700', color: '#1a56db' },
  detailStok: { fontSize: 12, color: '#8a8fa8', marginTop: 6 },
  detailButtons: { flexDirection: 'row', gap: 8, marginTop: 20, width: '100%' },
  btnBatalDetail: {
    flex: 1, paddingVertical: 13, borderRadius: 12, borderWidth: 1.5, borderColor: '#e8eaf0',
    alignItems: 'center', justifyContent: 'center',
  },
  btnBatalDetailText: { fontSize: 13, fontWeight: '600', color: '#4a5068' },
  btnSimpanDetail: {
    flex: 1.6, paddingVertical: 13, borderRadius: 12, backgroundColor: '#1a56db',
    alignItems: 'center', justifyContent: 'center',
  },
  btnSimpanDetailDisabled: { backgroundColor: '#c0c4d6' },
  btnSimpanDetailText: { fontSize: 12, fontWeight: '700', color: '#fff', textAlign: 'center' },

  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, width: '100%', position: 'absolute', bottom: 0 },
  modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  cartItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f0f2f8' },
  qtyBtn: { width: 28, height: 28, borderRadius: 6, borderWidth: 1, borderColor: '#e8eaf0', justifyContent: 'center', alignItems: 'center' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: '#e8eaf0' },
  totalLabel: { fontSize: 16, fontWeight: '600' },
  totalValue: { fontSize: 18, fontWeight: '700', color: '#1a56db' },
  bayarInput: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12, marginTop: 12, fontSize: 16 },
  kembalianText: { fontSize: 14, fontWeight: '600', color: '#16a34a', marginTop: 8 },
  modalButtons: { flexDirection: 'row', gap: 10, marginTop: 16 },
  btnBatal: { flex: 1, padding: 14, borderRadius: 8, borderWidth: 1, borderColor: '#e8eaf0', alignItems: 'center' },
  btnSimpan: { flex: 1, padding: 14, borderRadius: 8, backgroundColor: '#1a56db', alignItems: 'center' },
  btnSimpanText: { color: '#fff', fontWeight: '700' },
  quickAmountRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  quickAmountBtn: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8,
    borderWidth: 1, borderColor: '#e8eaf0', backgroundColor: '#fff',
  },
  quickAmountText: { fontSize: 12, color: '#4a5068', fontWeight: '600' },
});