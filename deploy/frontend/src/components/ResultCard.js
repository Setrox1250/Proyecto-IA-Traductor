import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { apiUrl } from '../api/client';
import { colors, fonts, shadows } from '../theme';
import {
  formatSeconds,
  formatSimilarity,
  formatTime,
} from '../utils/audio';
import { downloadAudio } from '../utils/download';
import AudioPlayer from './AudioPlayer';

function Chip({ icon, label, value }) {
  return (
    <View style={styles.chip}>
      <Ionicons name={icon} size={11} color={colors.inkSoft} />
      <Text style={styles.chipLabel}>{label}</Text>
      <Text style={styles.chipValue}>{value}</Text>
    </View>
  );
}

function Timing({ label, value }) {
  return (
    <View style={styles.timing}>
      <Text style={styles.timingLabel}>{label}</Text>
      <Text style={styles.timingValue}>{formatSeconds(value)}</Text>
    </View>
  );
}

const REFERENCE_BENCHMARK_METRICS = [
  { label: 'WER ASR', value: '6.13 %', detail: 'menor es mejor' },
  { label: 'CER ASR', value: '2.52 %', detail: 'menor es mejor' },
  { label: 'BLEU pipeline', value: '20.27', detail: 'mayor es mejor' },
  { label: 'chrF pipeline', value: '54.14', detail: 'mayor es mejor' },
  { label: 'ECAPA medio', value: '0.450', detail: 'coseno medio' },
];

export default function ResultCard({ result, onCorrectTranscription }) {
  const [downloadingFormat, setDownloadingFormat] = useState(null);
  const [showSupportId, setShowSupportId] = useState(false);
  const [isEditingTranscription, setIsEditingTranscription] = useState(false);
  const [correctedTranscription, setCorrectedTranscription] = useState(result.transcription_es);
  const [correctionError, setCorrectionError] = useState(null);
  const subtitleTime = formatTime(result.created_at);
  const expiresAt = formatTime(result.expires_at);

  const handleDownload = async (format) => {
    if (downloadingFormat) return;
    setDownloadingFormat(format);
    try {
      const isMp3 = format === 'mp3';
      await downloadAudio(
        apiUrl(
          isMp3
            ? result.audio.mp3_download_url
            : result.audio.download_url || result.audio.url,
        ),
        isMp3 ? result.audio.filename.replace(/\.wav$/i, '.mp3') : result.audio.filename,
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  const beginCorrection = () => {
    setCorrectedTranscription(result.transcription_es);
    setCorrectionError(null);
    setIsEditingTranscription(true);
  };

  const submitCorrection = async () => {
    const corrected = correctedTranscription.trim();
    if (!corrected) {
      setCorrectionError('Escribe una transcripción antes de regenerar el resultado.');
      return;
    }
    const completed = await onCorrectTranscription?.(corrected);
    if (completed) setIsEditingTranscription(false);
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.check}>
          <Ionicons name="checkmark" size={15} color={colors.white} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>Traducción completada</Text>
          <Text style={styles.subtitle}>
            {subtitleTime ? `${subtitleTime} · ` : ''}
            {formatSeconds(result.timings.total_sec)} de procesamiento
          </Text>
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>ES → EN</Text>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={[styles.lang, styles.langEs]}>
            <Text style={[styles.langText, styles.langTextEs]}>ES</Text>
          </View>
          <Text style={styles.sectionLabel}>Transcripción · Español</Text>
        </View>
        {result.transcription_source === 'user_corrected' ? (
          <View style={styles.correctedBadge}>
            <Ionicons name="create-outline" size={10} color={colors.primary} />
            <Text style={styles.correctedBadgeText}>Corregida manualmente</Text>
          </View>
        ) : null}
        {isEditingTranscription ? (
          <View style={styles.correctionEditor}>
            <TextInput
              accessibilityLabel="Corregir transcripción en español"
              multiline
              value={correctedTranscription}
              onChangeText={(value) => {
                setCorrectedTranscription(value);
                setCorrectionError(null);
              }}
              style={styles.correctionInput}
            />
            {correctionError ? <Text style={styles.correctionError}>{correctionError}</Text> : null}
            <View style={styles.correctionActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancelar corrección de transcripción"
                onPress={() => setIsEditingTranscription(false)}
                style={({ pressed }) => [styles.correctionCancel, pressed && styles.pressed]}
              >
                <Text style={styles.correctionCancelText}>Cancelar</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Regenerar WAV con la corrección"
                onPress={submitCorrection}
                style={({ pressed }) => [styles.correctionSubmit, pressed && styles.pressed]}
              >
                <Ionicons name="refresh" size={13} color={colors.white} />
                <Text style={styles.correctionSubmitText}>Regenerar WAV</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <>
            <Text style={styles.transcription}>{result.transcription_es}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Corregir transcripción"
              onPress={beginCorrection}
              style={({ pressed }) => [styles.correctButton, pressed && styles.pressed]}
            >
              <Ionicons name="create-outline" size={13} color={colors.primary} />
              <Text style={styles.correctButtonText}>Corregir transcripción</Text>
            </Pressable>
          </>
        )}
      </View>

      <View style={styles.divider}>
        <View style={styles.line} />
        <View style={styles.arrow}>
          <Ionicons name="arrow-down" size={11} color={colors.lavender} />
        </View>
        <View style={styles.line} />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={[styles.lang, styles.langEn]}>
            <Text style={[styles.langText, styles.langTextEn]}>EN</Text>
          </View>
          <Text style={[styles.sectionLabel, styles.sectionLabelEn]}>
            Traducción · English
          </Text>
        </View>
        <Text style={styles.translation}>{result.translation_en}</Text>
      </View>

      <LinearGradient
        colors={['#12685D', '#083F39']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.audioCard}
      >
        <View style={styles.audioHeader}>
          <View style={styles.audioIcon}>
            <Ionicons name="volume-high" size={14} color={colors.white} />
          </View>
          <View style={styles.audioTitle}>
            <Text style={styles.audioTitleText}>WAV generado en inglés</Text>
            <Text style={styles.audioSubtitle}>
              Voz condicionada por la referencia · XTTS-v2 · {result.audio.sample_rate / 1000} kHz
            </Text>
          </View>
          <View style={styles.waveBadge}>
            <Ionicons name="analytics-outline" size={13} color={colors.accent} />
          </View>
        </View>

        <View style={styles.audioPlayer}>
          <AudioPlayer
            source={apiUrl(result.audio.url)}
            duration={result.audio.duration_sec}
            variant="dark"
            label="audio traducido"
          />
        </View>

        <View style={styles.downloads}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Descargar audio traducido"
            onPress={() => handleDownload('wav')}
            disabled={Boolean(downloadingFormat)}
            style={({ pressed }) => [styles.download, pressed && styles.pressed, downloadingFormat && styles.disabled]}
          >
            <Ionicons name={downloadingFormat === 'wav' ? 'hourglass-outline' : 'download-outline'} size={15} color={colors.primaryDeep} />
            <Text style={styles.downloadText}>{downloadingFormat === 'wav' ? 'Preparando…' : 'Descargar WAV'}</Text>
            <Text style={styles.downloadSize}>{Math.round(result.audio.duration_sec)} s</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Descargar audio traducido en MP3"
            onPress={() => handleDownload('mp3')}
            disabled={Boolean(downloadingFormat)}
            style={({ pressed }) => [styles.download, pressed && styles.pressed, downloadingFormat && styles.disabled]}
          >
            <Ionicons name={downloadingFormat === 'mp3' ? 'hourglass-outline' : 'download-outline'} size={15} color={colors.primaryDeep} />
            <Text style={styles.downloadText}>{downloadingFormat === 'mp3' ? 'Convirtiendo…' : 'Descargar MP3'}</Text>
          </Pressable>
        </View>
      </LinearGradient>

      <View style={styles.metrics}>
        <Chip
          icon="analytics-outline"
          label="ECAPA de esta carga"
          value={formatSimilarity(result.speaker_similarity)}
        />
        <Chip
          icon="time-outline"
          label="Audio original"
          value={formatSeconds(result.input?.duration_sec)}
        />
        <Chip
          icon="volume-high-outline"
          label="WAV generado"
          value={formatSeconds(result.audio.duration_sec)}
        />
        <Chip
          icon="time-outline"
          label="Proceso total"
          value={formatSeconds(result.timings.total_sec)}
        />
        <Chip
          icon="server-outline"
          label="Modelo NMT"
          value="MarianMT base"
        />
      </View>

      <View style={styles.timingPanel}>
        <Text style={styles.timingTitle}>Tiempos del pipeline</Text>
        <View style={styles.timingGrid}>
          <Timing label="Preparación" value={result.timings.preprocessing_sec} />
          <Timing label="Transcripción" value={result.timings.asr_sec} />
          <Timing label="Traducción" value={result.timings.translation_sec} />
          <Timing label="Síntesis WAV" value={result.timings.xtts_sec} />
          <Timing label="ECAPA" value={result.timings.speaker_evaluation_sec} />
          <Timing label="API" value={result.timings.api_sec} />
        </View>
      </View>

      <View style={styles.benchmarkPanel}>
        <Text style={styles.benchmarkTitle}>Métricas de evaluación del modelo</Text>
        <Text style={styles.benchmarkSubtitle}>
          Referencia FLEURS es_419 · prueba oficial · n=20. No evalúan esta carga.
        </Text>
        <View style={styles.benchmarkGrid}>
          {REFERENCE_BENCHMARK_METRICS.map((metric) => (
            <View key={metric.label} style={styles.benchmarkMetric}>
              <Text style={styles.benchmarkLabel}>{metric.label}</Text>
              <Text style={styles.benchmarkValue}>{metric.value}</Text>
              <Text style={styles.benchmarkDetail}>{metric.detail}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.benchmarkNote}>
          No se muestra “accuracy” por archivo: requiere una transcripción y traducción
          humanas de referencia. La similitud ECAPA y los tiempos arriba sí corresponden
          a esta carga.
        </Text>
      </View>

      <Text style={styles.disclaimer}>
        La similitud ECAPA es una métrica objetiva de embeddings, no un porcentaje
        de identidad. La voz condicionada por la referencia es aproximada y el proceso
        no es en tiempo real.
      </Text>
      <View style={styles.supportRow}>
        <Text style={styles.expiryText}>
          {expiresAt ? `Disponible hasta aprox. ${expiresAt}.` : 'Resultado temporal.'}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mostrar referencia de soporte"
          onPress={() => setShowSupportId((value) => !value)}
        >
          <Text style={styles.supportButton}>
            {showSupportId ? 'Ocultar referencia' : 'Referencia de soporte'}
          </Text>
        </Pressable>
      </View>
      {showSupportId ? <Text style={styles.supportId}>ID: {result.id}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 680,
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderTopLeftRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(21,35,32,0.045)',
    padding: 16,
    ...shadows.card,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 14,
  },
  check: {
    width: 30,
    height: 30,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.online,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: 15,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  subtitle: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.inkFaint,
    marginTop: 2,
  },
  badge: {
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: colors.lavenderSoft,
  },
  badgeText: {
    fontFamily: fonts.extrabold,
    fontSize: 8.5,
    letterSpacing: 0.5,
    color: colors.lavender,
  },
  section: {
    gap: 5,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lang: {
    width: 22,
    height: 16,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langEs: {
    backgroundColor: colors.accentSoft,
  },
  langEn: {
    backgroundColor: colors.lavenderSoft,
  },
  langText: {
    fontFamily: fonts.extrabold,
    fontSize: 8,
    letterSpacing: 0.4,
  },
  langTextEs: {
    color: '#B36B2C',
  },
  langTextEn: {
    color: colors.lavender,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    letterSpacing: 0.55,
    textTransform: 'uppercase',
    color: colors.inkFaint,
  },
  sectionLabelEn: {
    color: colors.lavender,
  },
  transcription: {
    fontFamily: fonts.medium,
    fontSize: 14,
    lineHeight: 21,
    color: colors.inkSoft,
  },
  correctedBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: colors.primarySoft,
  },
  correctedBadgeText: { fontFamily: fonts.bold, fontSize: 8.5, color: colors.primary },
  correctButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 7,
    paddingVertical: 4,
  },
  correctButtonText: { fontFamily: fonts.bold, fontSize: 10, color: colors.primary },
  correctionEditor: { marginTop: 2 },
  correctionInput: {
    minHeight: 88,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 10,
    fontFamily: fonts.medium,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  correctionError: { fontFamily: fonts.medium, fontSize: 9.5, color: colors.danger, marginTop: 5 },
  correctionActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
  correctionCancel: { paddingHorizontal: 10, paddingVertical: 7 },
  correctionCancelText: { fontFamily: fonts.bold, fontSize: 10, color: colors.inkSoft },
  correctionSubmit: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 9, backgroundColor: colors.primary },
  correctionSubmitText: { fontFamily: fonts.bold, fontSize: 10, color: colors.white },
  translation: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginVertical: 12,
  },
  line: {
    height: 1,
    flex: 1,
    backgroundColor: colors.lavenderLine,
  },
  arrow: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.lavenderSoft,
  },
  audioCard: {
    borderRadius: 18,
    padding: 12,
    marginTop: 15,
  },
  audioHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 11,
  },
  audioIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  audioTitle: {
    flex: 1,
  },
  audioTitleText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.white,
  },
  audioSubtitle: {
    fontFamily: fonts.medium,
    fontSize: 9,
    color: 'rgba(255,255,255,0.55)',
    marginTop: 1,
  },
  waveBadge: {
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  audioPlayer: {
    marginBottom: 12,
  },
  downloads: {
    gap: 7,
  },
  download: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: colors.white,
  },
  downloadText: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: 10.5,
    color: colors.primaryDeep,
  },
  downloadSize: {
    fontFamily: fonts.bold,
    fontSize: 9,
    color: colors.inkFaint,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.7,
  },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 11,
  },
  timingPanel: {
    marginTop: 13,
    padding: 11,
    borderRadius: 14,
    backgroundColor: colors.surfaceMuted,
  },
  timingTitle: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.inkSoft,
    marginBottom: 8,
  },
  timingGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  timing: {
    minWidth: 88,
    flexGrow: 1,
  },
  timingLabel: {
    fontFamily: fonts.medium,
    fontSize: 8.5,
    color: colors.inkFaint,
  },
  timingValue: {
    fontFamily: fonts.extrabold,
    fontSize: 10,
    color: colors.inkSoft,
    marginTop: 1,
  },
  benchmarkPanel: {
    marginTop: 13,
    padding: 11,
    borderWidth: 1,
    borderColor: colors.lavenderLine,
    borderRadius: 14,
    backgroundColor: colors.lavenderSoft,
  },
  benchmarkTitle: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.inkSoft,
  },
  benchmarkSubtitle: {
    fontFamily: fonts.medium,
    fontSize: 8.5,
    lineHeight: 12,
    color: colors.inkFaint,
    marginTop: 3,
  },
  benchmarkGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 9,
  },
  benchmarkMetric: {
    minWidth: 92,
    flexGrow: 1,
  },
  benchmarkLabel: {
    fontFamily: fonts.medium,
    fontSize: 8.5,
    color: colors.inkFaint,
  },
  benchmarkValue: {
    fontFamily: fonts.extrabold,
    fontSize: 11,
    color: colors.lavender,
    marginTop: 1,
  },
  benchmarkDetail: {
    fontFamily: fonts.medium,
    fontSize: 8,
    color: colors.inkFaint,
    marginTop: 1,
  },
  benchmarkNote: {
    fontFamily: fonts.medium,
    fontSize: 8.5,
    lineHeight: 12,
    color: colors.inkFaint,
    marginTop: 9,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceMuted,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  chipLabel: {
    fontFamily: fonts.medium,
    fontSize: 9,
    color: colors.inkFaint,
  },
  chipValue: {
    fontFamily: fonts.extrabold,
    fontSize: 9,
    color: colors.inkSoft,
  },
  disclaimer: {
    fontFamily: fonts.medium,
    fontSize: 9,
    lineHeight: 13,
    color: colors.inkFaint,
    marginTop: 9,
  },
  supportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 9,
  },
  expiryText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 8.5,
    color: colors.inkFaint,
  },
  supportButton: {
    fontFamily: fonts.bold,
    fontSize: 8.5,
    color: colors.primary,
  },
  supportId: {
    fontFamily: fonts.medium,
    fontSize: 8.5,
    color: colors.inkFaint,
    marginTop: 4,
  },
});
