/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Win11PickerEntry {
  value: string;
  label: string;
  keywords: string;
  category: string;
}

export const EMOJI_CATALOG: Win11PickerEntry[] = [
  // Smileys & Emotion
  { value: '😀', label: 'Grinning Face', keywords: 'smile happy grin', category: 'Smileys' },
  { value: '😃', label: 'Grinning Big Eyes', keywords: 'happy joy smile', category: 'Smileys' },
  { value: '😄', label: 'Grinning Smiling Eyes', keywords: 'laugh happy smile', category: 'Smileys' },
  { value: '😁', label: 'Beaming Face', keywords: 'grin smile teeth', category: 'Smileys' },
  { value: '😅', label: 'Grinning Sweat', keywords: 'nervous relief haha', category: 'Smileys' },
  { value: '😂', label: 'Tears of Joy', keywords: 'laugh lol crying funny', category: 'Smileys' },
  { value: '🤣', label: 'Rolling Laughing', keywords: 'rofl lol hilarious', category: 'Smileys' },
  { value: '😊', label: 'Smiling Face', keywords: 'blush happy warm', category: 'Smileys' },
  { value: '😇', label: 'Smiling Halo', keywords: 'angel innocent good', category: 'Smileys' },
  { value: '🥰', label: 'Smiling with Hearts', keywords: 'love adore cute', category: 'Smileys' },
  { value: '😍', label: 'Heart Eyes', keywords: 'love crush amazing', category: 'Smileys' },
  { value: '🤩', label: 'Star Struck', keywords: 'wow amazed excited', category: 'Smileys' },
  { value: '😎', label: 'Smiling Sunglasses', keywords: 'cool chill awesome', category: 'Smileys' },
  { value: '🤔', label: 'Thinking Face', keywords: 'hmm ponder question', category: 'Smileys' },
  { value: '🤨', label: 'Raised Eyebrow', keywords: 'skeptical sus curious', category: 'Smileys' },
  { value: '😐', label: 'Neutral Face', keywords: 'meh straight ok', category: 'Smileys' },
  { value: '😏', label: 'Smirking Face', keywords: 'smirk sly wink', category: 'Smileys' },
  { value: '😌', label: 'Relieved Face', keywords: 'calm peaceful zen', category: 'Smileys' },
  { value: '😴', label: 'Sleeping Face', keywords: 'sleep tired zzz nap', category: 'Smileys' },
  { value: '🤯', label: 'Exploding Head', keywords: 'mind blown shocked wow', category: 'Smileys' },
  { value: '🥳', label: 'Partying Face', keywords: 'party celebrate birthday', category: 'Smileys' },
  { value: '😭', label: 'Loudly Crying', keywords: 'sad cry sob', category: 'Smileys' },
  { value: '😤', label: 'Triumph Steam', keywords: 'proud mad huff', category: 'Smileys' },
  { value: '🥺', label: 'Pleading Face', keywords: 'please cute puppy eyes', category: 'Smileys' },

  // Gestures & People
  { value: '👍', label: 'Thumbs Up', keywords: 'yes ok approve good like', category: 'Gestures' },
  { value: '👎', label: 'Thumbs Down', keywords: 'no dislike bad', category: 'Gestures' },
  { value: '👏', label: 'Clapping Hands', keywords: 'applause bravo congrats', category: 'Gestures' },
  { value: '🙌', label: 'Raising Hands', keywords: 'hooray celebrate praise', category: 'Gestures' },
  { value: '🤝', label: 'Handshake', keywords: 'deal agree partner', category: 'Gestures' },
  { value: '🙏', label: 'Folded Hands', keywords: 'thanks please hope', category: 'Gestures' },
  { value: '👋', label: 'Waving Hand', keywords: 'hello hi bye wave', category: 'Gestures' },
  { value: '✌️', label: 'Victory Hand', keywords: 'peace two', category: 'Gestures' },
  { value: '👌', label: 'OK Hand', keywords: 'perfect okay nice', category: 'Gestures' },
  { value: '💪', label: 'Flexed Biceps', keywords: 'strong muscle power gym', category: 'Gestures' },
  { value: '🫶', label: 'Heart Hands', keywords: 'love care support', category: 'Gestures' },
  { value: '👀', label: 'Eyes', keywords: 'look watch see peek', category: 'Gestures' },

  // Hearts & Celebration
  { value: '❤️', label: 'Red Heart', keywords: 'love heart like', category: 'Hearts' },
  { value: '💙', label: 'Blue Heart', keywords: 'windows blue love heart', category: 'Hearts' },
  { value: '💚', label: 'Green Heart', keywords: 'green heart eco', category: 'Hearts' },
  { value: '💛', label: 'Yellow Heart', keywords: 'gold friend heart', category: 'Hearts' },
  { value: '💜', label: 'Purple Heart', keywords: 'purple heart', category: 'Hearts' },
  { value: '🔥', label: 'Fire', keywords: 'hot lit flame trending', category: 'Hearts' },
  { value: '✨', label: 'Sparkles', keywords: 'shine magic new clean', category: 'Hearts' },
  { value: '🎉', label: 'Party Popper', keywords: 'celebrate confetti win', category: 'Hearts' },
  { value: '🌟', label: 'Glowing Star', keywords: 'star favorite highlight', category: 'Hearts' },
  { value: '💯', label: 'Hundred Points', keywords: '100 perfect score', category: 'Hearts' },
  { value: '⚡', label: 'High Voltage', keywords: 'lightning fast power energy', category: 'Hearts' },
  { value: '🏆', label: 'Trophy', keywords: 'winner award champion', category: 'Hearts' },

  // Objects & Work
  { value: '💻', label: 'Laptop', keywords: 'computer code work pc', category: 'Objects' },
  { value: '🖥️', label: 'Desktop Computer', keywords: 'monitor screen pc windows', category: 'Objects' },
  { value: '🪟', label: 'Window', keywords: 'windows pane glass', category: 'Objects' },
  { value: '📁', label: 'File Folder', keywords: 'folder directory explorer', category: 'Objects' },
  { value: '📌', label: 'Pushpin', keywords: 'pin tack save', category: 'Objects' },
  { value: '🚀', label: 'Rocket', keywords: 'launch ship fast space', category: 'Objects' },
  { value: '💡', label: 'Light Bulb', keywords: 'idea tip smart', category: 'Objects' },
  { value: '🎯', label: 'Direct Hit', keywords: 'target goal focus bullseye', category: 'Objects' },
  { value: '🎵', label: 'Musical Note', keywords: 'music song audio', category: 'Objects' },
  { value: '🎧', label: 'Headphone', keywords: 'audio listen music', category: 'Objects' },
  { value: '☕', label: 'Hot Beverage', keywords: 'coffee tea break mug', category: 'Objects' },
  { value: '🎮', label: 'Video Game', keywords: 'game controller play', category: 'Objects' },

  // Status Symbols
  { value: '✅', label: 'Check Mark Button', keywords: 'done check pass yes', category: 'Symbols' },
  { value: '❌', label: 'Cross Mark', keywords: 'error cancel wrong no', category: 'Symbols' },
  { value: '⚠️', label: 'Warning', keywords: 'alert caution notice', category: 'Symbols' },
  { value: 'ℹ️', label: 'Information', keywords: 'info help details', category: 'Symbols' },
  { value: '🔒', label: 'Locked', keywords: 'security privacy lock', category: 'Symbols' },
  { value: '🔑', label: 'Key', keywords: 'password auth access', category: 'Symbols' },
  { value: '🔔', label: 'Bell', keywords: 'notification alert ring', category: 'Symbols' },
  { value: '🌐', label: 'Globe Meridians', keywords: 'web browser internet world', category: 'Symbols' },
];

export const KAOMOJI_CATALOG: Win11PickerEntry[] = [
  { value: '¯\\_(ツ)_/¯', label: 'Shrug', keywords: 'shrug idk whatever', category: 'Classic' },
  { value: '(•‿•)', label: 'Happy', keywords: 'smile happy cute', category: 'Happy' },
  { value: '(^‿^)', label: 'Cheerful', keywords: 'smile glad grin', category: 'Happy' },
  { value: '(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧', label: 'Sparkle Joy', keywords: 'magic excited yay', category: 'Happy' },
  { value: '(づ｡◕‿‿◕｡)づ', label: 'Hug', keywords: 'hug warm cute', category: 'Happy' },
  { value: '(•̀ᴗ•́)و ̑̑', label: 'Determined', keywords: 'yes cheer win', category: 'Classic' },
  { value: '(☞ﾟ∀ﾟ)☞', label: 'Pointing', keywords: 'ayy nice you', category: 'Classic' },
  { value: '(｡♥‿♥｡)', label: 'In Love', keywords: 'love hearts crush', category: 'Happy' },
  { value: '(¬_¬)', label: 'Unimpressed', keywords: 'stare annoyed sigh', category: 'Acting' },
  { value: '(ಠ_ಠ)', label: 'Disapproval', keywords: 'look judge serious', category: 'Acting' },
  { value: '(>_<)', label: 'Frustrated', keywords: 'oops cringe tight', category: 'Acting' },
  { value: '(╯°□°)╯︵ ┻━┻', label: 'Table Flip', keywords: 'flip angry rage', category: 'Acting' },
  { value: '┬─┬ノ( º _ ºノ)', label: 'Put Table Back', keywords: 'calm fix tidy', category: 'Acting' },
  { value: '(╥﹏╥)', label: 'Crying', keywords: 'sad tears cry', category: 'Acting' },
  { value: '(っ◔◡◔)っ ♥', label: 'Send Love', keywords: 'heart gift hug', category: 'Happy' },
  { value: 'ʕ•ᴥ•ʔ', label: 'Bear', keywords: 'cute animal bear', category: 'Animals' },
];

export const SYMBOLS_CATALOG: Win11PickerEntry[] = [
  // General & Windows Typography
  { value: '—', label: 'Em Dash', keywords: 'dash punctuation em', category: 'General' },
  { value: '–', label: 'En Dash', keywords: 'dash range en', category: 'General' },
  { value: '…', label: 'Horizontal Ellipsis', keywords: 'dots more ellipsis', category: 'General' },
  { value: '•', label: 'Bullet', keywords: 'dot list bullet', category: 'General' },
  { value: '©', label: 'Copyright', keywords: 'copyright legal c', category: 'General' },
  { value: '®', label: 'Registered', keywords: 'trademark legal r', category: 'General' },
  { value: '™', label: 'Trademark', keywords: 'tm brand legal', category: 'General' },
  { value: '°', label: 'Degree', keywords: 'temperature angle degree', category: 'General' },
  { value: '§', label: 'Section Sign', keywords: 'section law paragraph', category: 'General' },
  { value: '†', label: 'Dagger', keywords: 'footnote dagger', category: 'General' },

  // Arrows & Checks
  { value: '←', label: 'Left Arrow', keywords: 'arrow left back', category: 'Arrows' },
  { value: '→', label: 'Right Arrow', keywords: 'arrow right next', category: 'Arrows' },
  { value: '↑', label: 'Up Arrow', keywords: 'arrow up top', category: 'Arrows' },
  { value: '↓', label: 'Down Arrow', keywords: 'arrow down bottom', category: 'Arrows' },
  { value: '↔', label: 'Left Right Arrow', keywords: 'arrow both swap', category: 'Arrows' },
  { value: '✓', label: 'Check Mark', keywords: 'tick check done', category: 'Arrows' },
  { value: '✕', label: 'Multiplication X', keywords: 'close cross x', category: 'Arrows' },
  { value: '★', label: 'Black Star', keywords: 'star rating favorite', category: 'Arrows' },

  // Currency
  { value: '$', label: 'Dollar Sign', keywords: 'usd dollar money currency', category: 'Currency' },
  { value: '€', label: 'Euro Sign', keywords: 'eur euro money currency', category: 'Currency' },
  { value: '£', label: 'Pound Sign', keywords: 'gbp pound money currency', category: 'Currency' },
  { value: '¥', label: 'Yen Sign', keywords: 'jpy yen yuan currency', category: 'Currency' },
  { value: '₹', label: 'Rupee Sign', keywords: 'inr rupee currency', category: 'Currency' },
  { value: '¢', label: 'Cent Sign', keywords: 'cent money coin', category: 'Currency' },

  // Math
  { value: '±', label: 'Plus-Minus', keywords: 'math plus minus tolerance', category: 'Math' },
  { value: '×', label: 'Multiply', keywords: 'math times multiply', category: 'Math' },
  { value: '÷', label: 'Divide', keywords: 'math division divide', category: 'Math' },
  { value: '≈', label: 'Approximately Equal', keywords: 'approx math equal', category: 'Math' },
  { value: '≠', label: 'Not Equal', keywords: 'math unequal different', category: 'Math' },
  { value: '≤', label: 'Less or Equal', keywords: 'math less equal', category: 'Math' },
  { value: '≥', label: 'Greater or Equal', keywords: 'math greater equal', category: 'Math' },
  { value: '∞', label: 'Infinity', keywords: 'math forever infinity', category: 'Math' },
  { value: 'π', label: 'Pi', keywords: 'math circle pi', category: 'Math' },
  { value: '√', label: 'Square Root', keywords: 'math radical root', category: 'Math' },
  { value: '∑', label: 'Summation', keywords: 'sigma sum math', category: 'Math' },
  { value: '∆', label: 'Delta', keywords: 'triangle delta change', category: 'Math' },
];

export function filterPickerCatalog(
  entries: Win11PickerEntry[],
  query: string,
  category: string = 'All'
): Win11PickerEntry[] {
  const q = query.trim().toLowerCase();
  const cat = (category || 'all').trim().toLowerCase();
  return entries.filter((item) => {
    if (cat !== 'all' && item.category.toLowerCase() !== cat) return false;
    if (!q) return true;
    return (
      item.value.toLowerCase().includes(q) ||
      item.label.toLowerCase().includes(q) ||
      item.keywords.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });
}

export function recordRecentPickerValue(
  recent: string[],
  value: string,
  maxItems: number = 16
): string[] {
  return [value, ...recent.filter((v) => v !== value)].slice(0, maxItems);
}
