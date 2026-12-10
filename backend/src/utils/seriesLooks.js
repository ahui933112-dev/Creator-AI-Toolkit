// Built-in visual looks for series. A look fixes the LIGHT, COLOUR, CAMERA, TEXTURE and AMBIENCE of every
// episode so a long series stays visually consistent. The AI adapts the base palette to the story;
// it never copies a specific film, brand or character.
const P = (...pairs) => pairs.map(([hex, role]) => ({ hex, role }));

export const SERIES_LOOKS = [
  { value: 'neon_rain_night', label: 'Neon Rain Night', description: 'Wet streets at night, magenta and cyan signs reflected in puddles.',
    caption: 'yellow_text', palette: P(['#0B1020', 'Background'], ['#1B2A4A', 'Shadow'], ['#00E5FF', 'Key light'], ['#FF2E93', 'Accent'], ['#FFD166', 'Highlight'], ['#F4F7FF', 'Subtitle']),
    lighting: 'Low-key night. Light comes only from signs, windows and street lamps (practical lights). Rim light in cyan or magenta on faces. Wet ground reflects the colours.',
    camera: 'Mostly medium and close shots, low angles, slow push-in. Shallow depth of field with soft glowing bokeh in the background.',
    texture: 'Glossy surfaces, light haze or rain streaks, slight bloom on bright lights.', ambience: 'Rain, distant traffic hum, buzzing neon, occasional footsteps in puddles.' },
  { value: 'candle_shrine_gold', label: 'Candlelit Gold', description: 'Warm orange flame points on near-black space. Old rooms, shrines, ritual scenes.',
    caption: 'plain', palette: P(['#0A0604', 'Background'], ['#2B160B', 'Shadow'], ['#FF9F1C', 'Key light'], ['#C8372D', 'Accent'], ['#FFE3A3', 'Highlight'], ['#FFF4DC', 'Subtitle']),
    lighting: 'Very dark scene lit by a few small flames. Light flickers and falls off quickly, so faces are half in shadow. No cool light except one faint blue hint at a window.',
    camera: 'Static or very slow shots. Close-ups on hands, flames and objects. Wide shots keep large dark areas on screen.', texture: 'Soft film grain, warm glow, drifting smoke or incense.', ambience: 'Flame crackle, wood creaks, a low drone, long silences.' },
  { value: 'cold_clinic', label: 'Cold Clinic', description: 'Pale green-white fluorescent light, empty corridors, a feeling of being watched.',
    caption: 'red_pill', palette: P(['#0E1412', 'Background'], ['#27332F', 'Shadow'], ['#CFE8DC', 'Key light'], ['#D62839', 'Accent'], ['#8FB8A6', 'Highlight'], ['#FFFFFF', 'Subtitle']),
    lighting: 'Flat overhead fluorescent light with one tube flickering. Hard shadows under objects. Colour is drained, with red used only for warnings.',
    camera: 'Symmetrical wide shots down corridors, static frames, sudden slow zoom on a door or a face. Long empty space around people.', texture: 'Clean glossy floors, slight green tint, faint noise in dark areas.', ambience: 'Electrical hum, distant announcement, squeaking wheels, silence that breaks suddenly.' },
  { value: 'golden_hour_memory', label: 'Golden Hour Memory', description: 'Low amber sun, soft haze and warm shadows. Nostalgic and gentle.',
    caption: 'plain', palette: P(['#2A1A12', 'Background'], ['#6B3E2E', 'Shadow'], ['#FFB454', 'Key light'], ['#E56B6F', 'Accent'], ['#FFE8C2', 'Highlight'], ['#FFFFFF', 'Subtitle']),
    lighting: 'Low sun from the side or behind, creating a warm rim and long shadows. Soft haze in the air. Shadows stay warm brown, never pure black.',
    camera: 'Gentle handheld feeling, slow drifts, shots through leaves or windows, sun flare at the edge of frame.', texture: 'Soft focus on edges, light dust particles, warm film grain.', ambience: 'Birds, wind, distant children, soft acoustic room tone.' },
  { value: 'misty_forest_dawn', label: 'Misty Forest Dawn', description: 'Blue-green fog between trees and pale light beams. Quiet, mysterious nature.',
    caption: 'plain', palette: P(['#0D1B1E', 'Background'], ['#1F3B3D', 'Shadow'], ['#BFE3D0', 'Key light'], ['#E9C46A', 'Accent'], ['#7FB5A5', 'Highlight'], ['#F3FFF8', 'Subtitle']),
    lighting: 'Soft diffused light with visible beams (god rays) through fog. Backlight outlines characters. Contrast is gentle, colours are cool and slightly teal.',
    camera: 'Wide establishing shots with layered depth (foreground trees, mid fog, far hills). Slow tracking moves. Close shots keep fog behind the subject.', texture: 'Volumetric fog, wet leaves, soft grain.', ambience: 'Dripping water, insects, distant animal calls, very soft wind.' },
  { value: 'pastel_clay_miniature', label: 'Pastel Clay Miniature', description: 'Soft clay-model world with tilt-shift focus and stop-motion movement.',
    caption: 'dark_box', palette: P(['#FFF1E6', 'Background'], ['#C9B6D9', 'Shadow'], ['#FFD6A5', 'Key light'], ['#FF8FAB', 'Accent'], ['#A0E7E5', 'Highlight'], ['#3D2C4A', 'Subtitle']),
    lighting: 'Large soft overhead light like a small studio. Shadows are gentle and slightly coloured (lilac). No harsh contrast.',
    camera: 'Top-down and three-quarter views like a miniature set. Tilt-shift blur at top and bottom. Movement is stepped at about 12 frames per second.', texture: 'Visible fingerprints and clay surface, felt and cardboard props, slight imperfection.', ambience: 'Light wooden clicks, soft pops, tiny footsteps, cheerful quiet music.' },
  { value: 'flat_market_day', label: 'Flat Colour Market Day', description: 'Bright flat vector scene with clear shapes, readable signs and no heavy shadows.',
    caption: 'red_pill', palette: P(['#FFF7E0', 'Background'], ['#2E4057', 'Shadow'], ['#FFC857', 'Key light'], ['#E4572E', 'Accent'], ['#29B6A9', 'Highlight'], ['#1B1B1E', 'Subtitle']),
    lighting: 'Even daylight with no cast shadows. Shapes are separated by colour, not by light. A thin darker outline on important objects.',
    camera: 'Flat side-on views, slow horizontal pans, and a simple zoom to a prop. Layers move at different speeds to create depth.', texture: 'Clean vector fills, optional paper-grain overlay, bold readable signs.', ambience: 'Market chatter, bicycle bells, sizzling, upbeat light rhythm.' },
  { value: 'noir_red_accent', label: 'Noir with One Red', description: 'Near black-and-white, hard contrast, and a single red detail that tells the story.',
    caption: 'plain', palette: P(['#0A0A0A', 'Background'], ['#2B2B2B', 'Shadow'], ['#EDEDED', 'Key light'], ['#D90429', 'Accent'], ['#9A9A9A', 'Highlight'], ['#FFFFFF', 'Subtitle']),
    lighting: 'Hard single-source light with strong shadows (window blinds, a lamp, a doorway). Everything is grey except one red object per scene.',
    camera: 'Dutch angles, low shots, long shadows on walls, slow lateral moves. Hold on the red detail before the cut.', texture: 'Film grain, smoke, rain on glass.', ambience: 'Clock ticking, rain, a distant siren, sparse low piano or bass.' },
  { value: 'storybook_watercolor', label: 'Storybook Watercolor', description: 'Hand-painted wash colours on paper, soft edges and picture-book framing.',
    caption: 'dark_box', palette: P(['#FDF6E3', 'Background'], ['#8E7DBE', 'Shadow'], ['#F6BD60', 'Key light'], ['#F28482', 'Accent'], ['#84A59D', 'Highlight'], ['#3A3347', 'Subtitle']),
    lighting: 'No real light sources; brightness comes from paint. Light areas are left as bare paper, dark areas are layered washes.',
    camera: 'Like turning pages: slow pans across wide paintings, gentle zoom into a detail, scenes that fade into each other.', texture: 'Visible paper grain, bleeding edges, pencil outline under the colour.', ambience: 'Soft piano or music box, page turns, light nature sounds.' },
  { value: 'clean_lab_future', label: 'Clean Lab Future', description: 'Cool white rooms, cyan interface glows and sharp, precise reflections.',
    caption: 'yellow_text', palette: P(['#EAF2F8', 'Background'], ['#1C2B3A', 'Shadow'], ['#FFFFFF', 'Key light'], ['#00B4D8', 'Accent'], ['#7B2CBF', 'Highlight'], ['#0B132B', 'Subtitle']),
    lighting: 'Bright soft panel light with cool white colour. Screens and holograms add cyan and violet glows on faces. Alarms change the whole room to red.',
    camera: 'Smooth gimbal-like moves, symmetrical framing, over-the-shoulder views of screens, quick whip pans during action.', texture: 'Glossy white surfaces, glass, light bloom, thin interface lines.', ambience: 'Soft machine hum, beeps, door hiss, low synth pulse.' },
  { value: 'sunbaked_countryside', label: 'Sunbaked Countryside', description: 'Hard noon sun, dusty yellow fields and deep blue sky. Hot, open, real.',
    caption: 'red_pill', palette: P(['#F2E2B1', 'Background'], ['#7A4E2D', 'Shadow'], ['#FFD25A', 'Key light'], ['#2D6A4F', 'Accent'], ['#3A86FF', 'Highlight'], ['#2B2118', 'Subtitle']),
    lighting: 'Strong overhead sun with short sharp shadows. Heat shimmer in the distance. Interiors are dark with bright door openings.',
    camera: 'Wide landscapes with a person very small, handheld follow shots, sun flare, sudden close-ups with squinting faces.', texture: 'Dust, dry grass, worn wood, slight overexposure.', ambience: 'Cicadas, wind in leaves, a distant motorbike, a dog barking.' },
  { value: 'moonlit_blue_night', label: 'Moonlit Blue Night', description: 'Everything blue under the moon, with small warm windows as the only comfort.',
    caption: 'dark_box', palette: P(['#050B1A', 'Background'], ['#102A43', 'Shadow'], ['#8EC5FC', 'Key light'], ['#FFB347', 'Accent'], ['#486581', 'Highlight'], ['#F0F4F8', 'Subtitle']),
    lighting: 'Cool moonlight from above or behind. Warm yellow windows and lamps are small islands of safety. Shadows are deep blue, not black.',
    camera: 'Wide quiet shots of houses and roads, slow dolly toward a lit window, over-the-shoulder views into the dark.', texture: 'Soft mist, subtle star field, cold breath in the air.', ambience: 'Crickets, a distant dog, wind, house creaks, a low hum.' },
  { value: 'cinematic_dusk', label: 'Cinematic Dusk', description: 'Orange-to-pink sky that turns into blue night, with teal shadows and warm skin tones.',
    caption: 'yellow_text', palette: P(['#1D2B53', 'Background'], ['#0F4C5C', 'Shadow'], ['#FF9E64', 'Key light'], ['#E36588', 'Accent'], ['#FFD6A5', 'Highlight'], ['#FFFFFF', 'Subtitle']),
    lighting: 'The sky changes across the episode: orange and pink at the start, deep blue at the end. Warm key light on faces, teal in the shadows.',
    camera: 'Wide anamorphic-feeling frames, slow crane or push-in, silhouettes against the sky, deliberate slow reveals.', texture: 'Smooth gradients, mild film grain, soft glow around lights.', ambience: 'Wind, distant city, slow orchestral or ambient pad.' },
  { value: 'paper_cutout_theatre', label: 'Paper Cutout Theatre', description: 'Layered paper shapes with soft drop shadows, like a small stage.',
    caption: 'plain', palette: P(['#F4E9D8', 'Background'], ['#5C4B51', 'Shadow'], ['#F2CC8F', 'Key light'], ['#E07A5F', 'Accent'], ['#81B29A', 'Highlight'], ['#3D405B', 'Subtitle']),
    lighting: 'Soft front light from above. Depth is shown by small drop shadows between paper layers, not by perspective.',
    camera: 'Layers slide at different speeds (parallax), curtains open and close, simple stage-like framing, scene changes by sliding paper.', texture: 'Cut edges, paper fibre, slight wobble in movement, stitched or painted details.', ambience: 'Paper rustle, light wood stage creaks, a small playful melody.' },
  { value: 'red_alert_survival', label: 'Red Alert Survival', description: 'Washed-out grey world with emergency red light and sudden darkness.',
    caption: 'red_pill', palette: P(['#101214', 'Background'], ['#2F3437', 'Shadow'], ['#C9D1D3', 'Key light'], ['#FF1F3D', 'Accent'], ['#7D8A8F', 'Highlight'], ['#FFFFFF', 'Subtitle']),
    lighting: 'Desaturated daylight or dim ambient light, interrupted by pulses of red emergency light. When power fails the scene drops to near black with one torch beam.',
    camera: 'Handheld energy, quick pushes, over-the-shoulder views, peeking around corners, abrupt whip pans at danger. Hold wide when the group is safe.', texture: 'Dust, cracked glass, grit, light smoke, strong vignette.', ambience: 'Distant alarms, heartbeat-like low pulse, breathing, sudden total silence before a scare.' },
  { value: 'cozy_lamp_room', label: 'Cozy Lamp Room', description: 'A warm home interior lit by lamps. Safe, quiet and a little lonely.',
    caption: 'dark_box', palette: P(['#2B1D1A', 'Background'], ['#5A3B34', 'Shadow'], ['#FFC78A', 'Key light'], ['#7DA2A9', 'Accent'], ['#FFE9CC', 'Highlight'], ['#FFF8EE', 'Subtitle']),
    lighting: 'Pools of warm lamp light with soft falloff and cool blue from a window. The edges of the room stay dark. Warmth means safety; when it changes to cold, something is wrong.',
    camera: 'Intimate medium shots, slow push-ins, shots over objects in the foreground (cup, plant, book), still frames that let the mood settle.', texture: 'Fabric, wood grain, steam, soft glow.', ambience: 'Clock, soft rain, distant neighbours, refrigerator hum, quiet music.' },
];

export const SERIES_LOOK_VALUES = SERIES_LOOKS.map((l) => l.value);

export const ENDING_TYPES = [
  { value: 'twist', label: 'Twist ending', hint: 'Finish each episode with a surprise that changes how the viewer understands what they just saw.' },
  { value: 'summary_card', label: 'Takeaway card', hint: 'Finish with a short on-screen summary or lesson in one sentence.' },
  { value: 'next_episode', label: 'Next-episode teaser', hint: 'Finish by showing a hint of the next episode and what is at stake.' },
  { value: 'cta', label: 'Comment call-to-action', hint: 'Finish by asking the viewer one specific question to answer in the comments.' },
];
export const SUBTITLE_STYLES = [
  { value: 'red_pill', label: 'Red highlight pill', hint: 'key words highlighted in a red rounded label' },
  { value: 'yellow_text', label: 'Yellow key words', hint: 'white text with key words in yellow' },
  { value: 'plain', label: 'Plain white text', hint: 'plain white text with a thin outline' },
  { value: 'dark_box', label: 'White text on dark box', hint: 'bold white text in a semi-transparent dark rounded box' },
];
export const LAYOUTS = [
  { value: 'full', label: 'Full screen 9:16', hint: 'full vertical screen' },
  { value: 'letterbox', label: 'Letterbox 16:9 with top and bottom text', hint: 'a 16:9 picture band in the middle with a title line above and a hook line below on black' },
];
export const CAST_SIZES = [
  { value: 'solo', label: 'One character', hint: 'one main character on screen almost all the time' },
  { value: 'duo', label: 'Two characters', hint: 'two main characters' },
  { value: 'group', label: 'Small group (3-4)', hint: '3-4 characters with different looks' },
  { value: 'none', label: 'No characters (hands, objects, graphics)', hint: 'no characters; use hands, objects, phone screens and graphics' },
];

const byValue = (list, v) => list.find((x) => x.value === v) ?? null;
export const seriesLook = (v) => byValue(SERIES_LOOKS, v);
export const productionOption = (list, v) => byValue(list, v);

export const seriesLooksMeta = () => SERIES_LOOKS.map(({ value, label, description, caption, palette }) => ({ value, label, description, caption, palette }));
export const productionMeta = (list) => list.map(({ value, label }) => ({ value, label }));
