// The system's own notifications, for a terminal that has none.

// Every character as its code: no quoting to get wrong, and no code page to lose letters in.
const literal = (text: string): string => `(-join[char[]](${Array.from({ length: text.length }, (_, i) => text.charCodeAt(i)).join(',')}))`

// Shown under the name of PowerShell: Windows shows nothing for a sender it does not know.
const SENDER = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'

export const toastScript = (title: string, text: string): string =>
  [
    "$ErrorActionPreference='Stop'",
    '[void][Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]',
    '$x=[Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent(5)',
    "$t=$x.GetElementsByTagName('text')",
    // Text nodes, so that markup in a name stays text.
    ...[title, text].map((words, i) => `[void]$t.Item(${i}).AppendChild($x.CreateTextNode(${literal(words)}))`),
    `[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('${SENDER}').Show([Windows.UI.Notifications.ToastNotification]::new($x))`,
  ].join(';')

// For macOS: the words are arguments of the script, never a part of it.
export const appleNotice = (title: string, text: string): string[] => [
  'osascript',
  ...['on run argv', 'display notification (item 2 of argv) with title (item 1 of argv)', 'end run'].flatMap(line => ['-e', line]),
  title, text,
]
