// What a finished download may open with one click: files that are only shown or played. Programs, scripts, web pages and
// macro documents are never started from the browser, they are shown in the folder. Pure.
export const canOpen = (name: string): boolean => /\.(pdf|txt|md|csv|png|jpe?g|gif|webp|bmp|mp3|m4a|wav|ogg|flac|mp4|mkv|webm|mov|docx|xlsx|pptx|odt|ods|odp|zip)$/i.test(name)
