// Запись голоса Адама для витрины. Пока null — кнопки «послушать» на странице НЕТ:
// показывать проигрыватель без разрешённой записи значило бы обещать пустое.
// Когда Творец разрешит запись: файл в public/audio/, сюда — путь и расшифровка.
export interface VoiceSample { src: string; transcript: string }
export const VOICE_SAMPLE: VoiceSample | null = null
