// src/screens/RiwayatScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList,
  ActivityIndicator, RefreshControl, TouchableOpacity, Modal, TextInput
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { collection, query, orderBy, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';
import StrukModal from '../components/StrukModal';

export default function RiwayatScreen() {
  const [transaksi, setTransaksi] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected]   = useState(null);
  const [search, setSearch]       = useState('');
  const [modalStruk, setModalStruk] = useState(false);

  async function loadTransaksi() {
    try {
      const q = query(collection(db, 'transaksi'), orderBy('tanggal', 'desc'));
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      setTransaksi(data);
    } catch (e) {
      console.error('Gagal load transaksi:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { loadTransaksi(); }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadTransaksi();
  }, []);

  function formatTanggal(timestamp) {
    if (!timestamp) return '-';
    const d = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
      ' ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }

  function fmt(n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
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
      <Text style={styles.title}>Riwayat Transaksi</Text>
      <Text style={styles.subtitle}>{transaksi.length} transaksi tercatat</Text>
      <TextInput
        style={styles.searchInput}
        placeholder="Cari no. transaksi..."
        value={search}
        onChangeText={setSearch}
      />

      <FlatList
        data={transaksi.filter(t => t.no_data?.toLowerCase().includes(search.toLowerCase()))}
        keyExtractor={item => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ paddingBottom: 20, paddingTop: 12 }}
        ListEmptyComponent={
          <Text style={styles.emptyText}>Belum ada transaksi</Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.trxCard} onPress={() => setSelected(item)}>
            <View style={{ flex: 1 }}>
              <Text style={styles.trxNo}>{item.no_data}</Text>
              <Text style={styles.trxTanggal}>{formatTanggal(item.tanggal)}</Text>
              <Text style={styles.trxKasir}>{item.kasir}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.trxTotal}>{fmt(item.total_harga)}</Text>
              <Text style={styles.trxItemCount}>{item.items?.length || 0} item</Text>
            </View>
          </TouchableOpacity>
        )}
      />

      {/* MODAL DETAIL */}
      <Modal visible={!!selected} animationType="slide" transparent onRequestClose={() => setSelected(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            {selected && (
              <>
                <Text style={styles.modalTitle}>Detail Transaksi</Text>
                <Text style={styles.modalNo}>{selected.no_data}</Text>
                <Text style={styles.modalTanggal}>{formatTanggal(selected.tanggal)}</Text>

                <FlatList
                  data={selected.items || []}
                  keyExtractor={(_, i) => String(i)}
                  style={{ maxHeight: 250, marginTop: 12 }}
                  renderItem={({ item }) => (
                    <View style={styles.itemRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemNama}>{item.nama_produk}</Text>
                        <Text style={styles.itemSub}>{fmt(item.harga_satuan)} x {item.jumlah}</Text>
                      </View>
                      <Text style={styles.itemSubtotal}>{fmt(item.subtotal)}</Text>
                    </View>
                  )}
                />

                <View style={styles.divider} />

                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Total</Text>
                  <Text style={styles.summaryValue}>{fmt(selected.total_harga)}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Tunai</Text>
                  <Text style={styles.summaryValueSmall}>{fmt(selected.uang_bayar)}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Kembalian</Text>
                  <Text style={styles.kembalianValue}>{fmt(selected.kembalian)}</Text>
                </View>

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity style={[styles.btnTutup, { flex: 1 }]} onPress={() => setSelected(null)}>
                    <Text style={styles.btnTutupText}>Tutup</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btnTutup, { flex: 1, backgroundColor: '#1a56db' }]}
                    onPress={() => setModalStruk(true)}
                  >
                    <Text style={[styles.btnTutupText, { color: '#fff' }]}>Lihat Struk</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
      <StrukModal
        visible={modalStruk}
        onClose={() => setModalStruk(false)}
        transaksi={selected}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f6fa', padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  title: { fontSize: 22, fontWeight: '700', color: '#1a1a2e' },
  subtitle: { fontSize: 12, color: '#8a8fa8', marginTop: 2 },
  trxCard: {
    flexDirection: 'row', backgroundColor: '#fff', borderRadius: 10,
    padding: 14, marginBottom: 8, borderWidth: 1, borderColor: '#e8eaf0'
  },
  trxNo: { fontSize: 13, fontWeight: '700', color: '#1a1a2e' },
  trxTanggal: { fontSize: 12, color: '#8a8fa8', marginTop: 2 },
  trxKasir: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },
  trxTotal: { fontSize: 15, fontWeight: '700', color: '#1a56db' },
  trxItemCount: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },
  emptyText: { textAlign: 'center', color: '#8a8fa8', marginTop: 60 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalNo: { fontSize: 14, fontWeight: '600', color: '#1a56db', marginTop: 4 },
  modalTanggal: { fontSize: 12, color: '#8a8fa8', marginTop: 2 },
  itemRow: { flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderColor: '#f0f2f8' },
  itemNama: { fontSize: 13, fontWeight: '600' },
  itemSub: { fontSize: 11, color: '#8a8fa8', marginTop: 2 },
  itemSubtotal: { fontSize: 13, fontWeight: '700', color: '#1a56db' },
  divider: { height: 1, backgroundColor: '#e8eaf0', marginVertical: 12 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  summaryLabel: { fontSize: 13, color: '#4a5068' },
  summaryValue: { fontSize: 16, fontWeight: '700', color: '#1a56db' },
  summaryValueSmall: { fontSize: 13, color: '#1a1a2e' },
  kembalianValue: { fontSize: 13, fontWeight: '700', color: '#16a34a' },
  btnTutup: {
    backgroundColor: '#f0f2f8', padding: 14, borderRadius: 10,
    alignItems: 'center', marginTop: 16
  },
  btnTutupText: { fontWeight: '600', color: '#4a5068' },
});