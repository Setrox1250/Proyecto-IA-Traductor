import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';

import { colors, fonts } from '../theme';
import { formatDuration } from '../utils/audio';

export default function RecordAudioCard({
  disabled = false,
  maxAudioSeconds = 120,
  onRecordingReady,
  onRecordingChange,
  onError,
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);
  const stopTimer = useRef(null);
  const isRecordingRef = useRef(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isWorking, setIsWorking] = useState(false);

  const clearStopTimer = () => {
    if (stopTimer.current) {
      clearTimeout(stopTimer.current);
      stopTimer.current = null;
    }
  };

  useEffect(() => () => clearStopTimer(), []);
  useEffect(() => onRecordingChange?.(isRecording), [isRecording, onRecordingChange]);

  const finishRecording = async () => {
    if (!isRecordingRef.current || isWorking) return;
    clearStopTimer();
    setIsWorking(true);
    try {
      await recorder.stop();
      const recordingUri = recorder.uri;
      const recordingStatus = recorder.getStatus();
      if (!recordingUri) {
        throw new Error('No se pudo guardar la grabación.');
      }

      const durationSec = Math.max(
        recorderState.durationMillis / 1000,
        recordingStatus.durationMillis / 1000,
      );
      let file;
      let mimeType = 'audio/mp4';
      let name = `grabacion_es_${Date.now()}.m4a`;
      let size = recordingStatus.fileSize || recorderState.fileSize;

      if (Platform.OS === 'web') {
        const blob = await fetch(recordingUri).then((response) => response.blob());
        mimeType = blob.type || 'audio/webm';
        name = `grabacion_es_${Date.now()}.webm`;
        file = new File([blob], name, { type: mimeType });
        size = file.size;
      }

      if (!size) {
        throw new Error('No se pudo determinar el tamaño de la grabación. Inténtalo de nuevo.');
      }

      await onRecordingReady?.({
        uri: recordingUri,
        name,
        size,
        mimeType,
        file,
        durationSec,
      });
    } catch (error) {
      onError?.(
        error?.message || 'No se pudo finalizar la grabación. Comprueba el micrófono e inténtalo de nuevo.',
      );
    } finally {
      setIsWorking(false);
      isRecordingRef.current = false;
      setIsRecording(false);
    }
  };

  const startRecording = async () => {
    if (disabled || isWorking) return;
    setIsWorking(true);
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && !window.isSecureContext) {
        throw new Error(
          'La grabación requiere HTTPS o localhost. Una URL http:// con una IP local no puede solicitar el micrófono.',
        );
      }
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        throw new Error(
          'El navegador no concedió el micrófono. Revísalo en el icono de permisos junto a la dirección de esta página y vuelve a intentarlo.',
        );
      }
      await recorder.prepareToRecordAsync();
      recorder.record();
      isRecordingRef.current = true;
      setIsRecording(true);
      stopTimer.current = setTimeout(finishRecording, maxAudioSeconds * 1000);
    } catch (error) {
      onError?.(
        error?.message || 'No se pudo iniciar la grabación. Comprueba el permiso del micrófono.',
      );
    } finally {
      setIsWorking(false);
    }
  };

  const elapsedSeconds = recorderState.durationMillis / 1000;

  return (
    <View style={[styles.card, isRecording && styles.recording]}>
      <View style={[styles.icon, isRecording && styles.iconRecording]}>
        {isWorking ? (
          <ActivityIndicator size="small" color={isRecording ? colors.danger : colors.primary} />
        ) : (
          <Ionicons name={isRecording ? 'radio' : 'mic-outline'} size={22} color={isRecording ? colors.danger : colors.primary} />
        )}
      </View>
      <View style={styles.copy}>
        <Text style={styles.title}>{isRecording ? 'Grabando audio…' : 'Graba un audio ahora'}</Text>
        <Text style={styles.description}>
          {isRecording
            ? `${formatDuration(elapsedSeconds)} · máximo ${formatDuration(maxAudioSeconds)}`
            : 'Solicitaremos permiso del micrófono solo al iniciar la grabación.'}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isRecording ? 'Detener grabación' : 'Grabar audio'}
        onPress={isRecording ? finishRecording : startRecording}
        disabled={isWorking || (!isRecording && disabled)}
        style={({ pressed }) => [
          styles.button,
          isRecording && styles.stopButton,
          pressed && styles.pressed,
          (isWorking || (!isRecording && disabled)) && styles.disabled,
        ]}
      >
        <Ionicons name={isRecording ? 'stop' : 'mic'} size={14} color={colors.white} />
        <Text style={styles.buttonText}>{isRecording ? 'Detener' : 'Grabar'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', maxWidth: 720, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 12, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  recording: { borderColor: '#F4D8D1', backgroundColor: '#FFF8F6' },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  iconRecording: { backgroundColor: '#FDEAE6' },
  copy: { flex: 1, minWidth: 0 },
  title: { fontFamily: fonts.bold, fontSize: 12, color: colors.ink },
  description: { fontFamily: fonts.medium, fontSize: 9.5, lineHeight: 14, color: colors.inkFaint, marginTop: 2 },
  button: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 11, borderRadius: 11, backgroundColor: colors.primary },
  stopButton: { backgroundColor: colors.danger },
  buttonText: { fontFamily: fonts.bold, fontSize: 10.5, color: colors.white },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.55 },
});
