# Raylight Studio — Plain-English Guide to Known Bugs

This guide explains all **48 issues** found during the review of Raylight Studio in simple, everyday language. The numbers (`#1`–`#48`) match the technical fix list in [AUDIT_FIX_LIST.md](file:///c:/Users/Sam%20Akinkunmi/Downloads/Raylight/AUDIT_FIX_LIST.md).

## At a Glance

- **25 Must Fix** — Things that visibly break, lose your work, or give wrong results while editing or exporting.
- **16 Should Fix** — Issues that slow the app down, waste memory or storage, confuse the user, or break on certain devices.
- **7 Nice to Have** — Behind-the-scenes cleanups, speed improvements, and smaller annoyances.

---

## Must Fix (25)

### Audio, Playback & Shots

#### #1. Pressing Spacebar doesn't play or pause in Audio and Video modes
- **What's wrong:** When you open the Audio or Video screen, the hidden timeline screen underneath still listens to the Spacebar. Pressing Space once tells the app to toggle play **twice** right away — turning it on and immediately back off.
- **Effect on the app:** Pressing Spacebar feels broken in both the Audio and Video screens. You have to click the Play button with your mouse instead.

#### #2. Splitting or duplicating a shot links the copy to the original
- **What's wrong:** When you split a shot in two or duplicate it, the new shot gets its own label, but everything inside it (text, shapes, images, lights, effects, animations) keeps the exact same hidden ID as the original shot.
- **Effect on the app:** Clicking an item highlights it in both shots at once. Deleting or editing an item in the copy can accidentally delete or change the original shot instead.

#### #3. Sound clips placed right at the beginning of a project don't play
- **What's wrong:** The audio player only triggers a clip when the playhead *crosses past* its starting time. It skips the very first moment when playback starts or loops back to zero.
- **Effect on the app:** Music or sound effects placed at `0.00s` (the very start of the timeline) stay completely silent, and the start of every loop misses its first beat or sound.

#### #4. Deleting an audio effect doesn't actually remove the sound change
- **What's wrong:** When you delete an audio effect (like Echo/Reverb, EQ, Compressor, or a volume boost), it disappears from the screen, but the sound processor stays switched on in the background.
- **Effect on the app:** Your audio keeps sounding altered even after you delete the effect. The only way to turn it off is to add a new effect of the same type and manually switch it off.

#### #5. Cutting an audio clip replays the wrong part, and audio work isn't saved
- **What's wrong:** First, when you slice an audio clip in half, the second half forgets where it was cut and starts playing from the very beginning of the sound file again. Second, audio tracks and clips are never saved to your computer.
- **Effect on the app:** Sliced audio sounds completely wrong. Worse, refreshing the page wipes out your entire audio arrangement, and switching between projects carries the old project's audio tracks into the new one.

#### #6. Duplicating a shot makes the project longer than the timeline allows
- **What's wrong:** When you right-click a shot and choose **Duplicate**, the new shot is added, but the app forgets to update the total length of the timeline.
- **Effect on the app:** The duplicated shot hangs past the end of the timeline. You can't move the playhead over it or play it back.

---

### Rendering, Exporting & Visual Effects

#### #7. Turning on any visual effect or color grade hides the background in "New engine" mode
- **What's wrong:** When using the experimental "New engine" mode, adding even a tiny glow, blur, or color adjustment causes the app to skip drawing the background layer.
- **Effect on the app:** Solid colors, background images, and animated shader backgrounds suddenly vanish whenever an effect or color grade is turned on.

#### #8. Exported videos with sound can be broken or fail silently
- **What's wrong:** When exporting a video in the browser, the app tells the video file to include an audio track *before* checking if the browser can actually encode that type of audio. It also doesn't properly handle or report errors while encoding.
- **Effect on the app:** On some browsers, exported MP4 videos end up with a damaged, empty audio track that can stop the video from playing on iPhones, Macs, or media players. If an error happens mid-export, it can fail quietly or leave background resources stuck open.

#### #9. Blurring or masking a warped/cloth layer clips its edges
- **What's wrong:** Soft blurs and feathered masks need extra invisible breathing room around a layer so the soft edges don't get cut off. When you also add a **Warp** or **Fabric** effect, the app accidentally shrinks that breathing room back down to the layer's original size.
- **Effect on the app:** The soft blur or mask gets chopped off into a hard box edge, and the layer looks distorted at the wrong size.

#### #10. Adding a filter or mask to a polygon turns it into a square (and drops Backdrop blur)
- **What's wrong:** The visual-effects system only knows how to draw rectangles and circles/ovals, ignores transparency on polygon shapes, and skips **Backdrop blur** whenever another effect (like Filters, Mask, or Color grade) is turned on at the same time.
- **Effect on the app:** Putting a mask, blur, or filter on a triangle or polygon turns it into an opaque rectangle. Turning on **Backdrop blur** alongside another effect makes the backdrop blur disappear completely.

---

### Layers, Drawing & Importing

#### #11. Groups placed inside other groups can't be ungrouped
- **What's wrong:** The **Ungroup** action only checks the top level of your layer list and never looks inside folders/groups.
- **Effect on the app:** If you put one group inside another group and later try to ungroup the inner one, nothing happens — it stays stuck grouped.

#### #12. Importing from Figma places items in the wrong spot and loses nested frames
- **What's wrong:** Figma measures positions from a box's top-left corner, while Raylight measures from the center. The importer forgets to account for half the box's width and height, and treats frames inside frames as blank rectangles.
- **Effect on the app:** Every imported Figma design lands shifted up and to the left, and anything inside nested Figma frames goes missing.

#### #13. Drawing shapes or paths misses the cursor on vertical and square videos
- **What's wrong:** The drawing overlay always assumes your canvas is widescreen (16:9).
- **Effect on the app:** On portrait (9:16), square (1:1), or 4:5 projects, drawn shapes, pen paths, and draggable corner points appear offset from where your mouse actually clicked.

---

### Animations & Motion Curves

#### #14. All Wiggle animation controls do nothing
- **What's wrong:** The sidebar controls save wiggle settings under one set of names (`amount`, `hz`, `target`), while the animation engine looks for completely different names (`amplitude`, `frequency`, `seed`) and only shakes position.
- **Effect on the app:** Dragging **Amt**, **Hz**, or changing **Target** (Rotation, Scale, Opacity, or Effects mix) has zero visible effect. Every wiggle shakes side-to-side at the same fixed speed and strength.

#### #15. Choosing "Custom bezier" or "Custom spring" gives plain flat motion
- **What's wrong:** When you pick **Custom bezier** or **Custom spring** from the easing dropdown, the app saves a placeholder label that the animation engine doesn't recognize, so it falls back to plain straight-line movement.
- **Effect on the app:** Instead of getting a smooth curve or bounce, the animation moves stiffly at a constant speed.

#### #16. Dragging curve handles doesn't follow your mouse
- **What's wrong:** The graph editor draws the motion curve in one height scale and reads your mouse position using a different height scale.
- **Effect on the app:** When you drag a curve handle up or down, the handle jumps roughly 21% away from your cursor, making fine tuning frustrating.

#### #17. Picking "Start", "End", or "Both" wipes out custom Physics spring settings
- **What's wrong:** Clicking any of the **Where** buttons (`Start`, `End`, `Both`) while editing a **Physics** spring silently switches it back to **Simple** mode.
- **Effect on the app:** Any custom stiffness, damping, mass, or velocity numbers you dialed in are instantly erased.

#### #42. Entrance and Exit animations ignore the Hide toggle and most settings
- **What's wrong:** The animation player never checks whether an **In** or **Out** preset is hidden (crossed-out eye icon), ignores start **Delay**, always treats spring timing as 1 second long, and ignores **Direction**, **Distance**, **Scale**, **Blur**, and Typewriter **Speed**.
- **Effect on the app:** Hiding an entrance/exit animation strikes through its name, yet it keeps playing anyway. Adjusting delay, slide direction, distance, scale, blur, or typing speed does nothing (and Blur/Rack Focus only slide the layer backward instead of blurring it).

#### #43. "Pinned" mode doesn't work for Tilt or Size animations
- **What's wrong:** Even though the sidebar offers a **Relative / Pinned** switch for Tilt and Size animations, the engine ignores it and always treats them as relative offsets.
- **Effect on the app:** Flipping a Tilt or Size animation to **Pinned** has no effect.

#### #44. Text animation controls are partially unwired or missing
- **What's wrong:** **Emphasis** ignores the chosen style (`Shake`, `Pulse`, `Bounce`, `Flash`) and strength — it always does the same small pulse. **Shimmer** ignores color, intensity, and width. **Counter** has a **From** number box but no **To** number box. And **Change text** / text reveal ignore whether the block plays forward or backward.
- **Effect on the app:** Changing text animation styles, shimmer settings, or counting goals doesn't behave as the controls promise.

#### #46. Simple springs jump suddenly on their final frame when Travel isn't 100%
- **What's wrong:** The animation engine forces every animation to end at exactly `100%` on the very last frame, before checking if the spring's **Travel** setting asked it to stop somewhere else (like `50%` or `150%`). Switching between Simple and Physics modes also resets Travel and Where.
- **Effect on the app:** Any Simple spring with Travel set to anything other than `100%` visibly snaps/pops on its final frame.

---

### Color Grading & Video Scopes

#### #18. Many Video Color Grading controls aren't connected yet
- **What's wrong:** Several visible controls in the Color Grading panel save numbers, but the image renderer never reads them. This affects **Mask by color**, mask shapes, **Shrink/grow**, **Denoise**, **Adjustments**, **Camera color space**, and most **Film** print timing sliders (film stock, print type, Red/Green/Blue, density, exposure, bleach).
- **Effect on the app:** Moving dozens of sliders and dropdowns in the Video Color panel produces no visible change on the picture.

#### #19. Setting Looks back to "None" doesn't undo the previous Look
- **What's wrong:** Choosing a color Look preset changes five sliders (exposure, contrast, warmth, tint, saturation). Choosing **None** afterward only clears the label and forgets to reset those five sliders.
- **Effect on the app:** You can't cleanly turn off a Look preset — the old colors stay baked in until you manually reset each slider or reset the whole grade.

#### #20. The Vectorscope stretches into an oval and shows targets in the wrong spots
- **What's wrong:** The color scope graphs are drawn at fixed low sizes and stretched to fit the panel. Also, the little color target boxes (Red, Blue, Green, etc.) are placed using slightly wrong math coordinates.
- **Effect on the app:** Resizing the bottom scopes dock squishes the circular Vectorscope into an oval and makes the lines look blurry on sharp screens. Pure colors don't line up dead-center inside their target boxes.

#### #45. The Tone Curve line ignores the Highlights dot and doesn't match the real picture
- **What's wrong:** The visual curve line draws itself by mirroring the Shadows dot and completely skips the Highlights dot. The line shape also doesn't match the straight-segment math actually used to color the video, and dragging dots on the **Colors** tab feels slightly offset from your mouse.
- **Effect on the app:** Dragging the **Highlights** dot moves the dot without bending the line, dragging **Shadows** bends the wrong side of the graph, and the preview curve doesn't accurately reflect the color grade you see on screen.

---

## Should Fix (16)

#### #21. Deleted projects leave uploaded media taking up storage forever
- **What's wrong:** When you delete a project, its settings and history are erased, but uploaded videos, images, and audio files stay stored in the browser's database. Temporary media links created in memory are also never cleared when switching projects.
- **Effect on the app:** Over time, browser disk space and memory usage keep growing and never get freed up.

#### #22. Saving version history temporarily loads 50 full project copies into memory
- **What's wrong:** To check whether to delete old history snapshots beyond the 50-snapshot limit, the app pulls every full saved copy of the project out of storage just to check its timestamp.
- **Effect on the app:** On big projects, saving a snapshot can cause a brief memory spike or hiccup.

#### #23. Eight on-screen panels refresh 60 times a second during playback
- **What's wrong:** Several overlays, inspector panels, and Audio screens re-draw their entire interface on every single frame while the video plays, even when nothing in them actually changed.
- **Effect on the app:** Playback can stutter or feel sluggish on complex projects, especially when overlays or the Audio screen are open.

#### #24. Switching browser tabs can stop playback, and rewinding in a loop can stall
- **What's wrong:** The playback timer doesn't cap how big a time jump it allows when returning to a paused browser tab. Also, looping backward hits a rounding edge case at the start of the video.
- **Effect on the app:** Leaving the tab and coming back can abruptly jump playback to the end and stop it. Rewinding in Loop mode can get stuck on the final frame.

#### #25. Pressing Escape doesn't close vector path editing or Depth of Field focus mode
- **What's wrong:** Pressing `Esc` steps back through tools and selections, but forgets to close the path-vertex editor and the blur focus crosshair overlay.
- **Effect on the app:** Pressing `Esc` deselects things while leaving those editing overlays stuck on screen.

#### #26. Visiting the Sounds page leaks audio engines and memory
- **What's wrong:** The Sounds page spins up a brand-new audio engine every time instead of sharing the main one, and decoded sound files stay in memory forever.
- **Effect on the app:** Visiting the Sounds page repeatedly can eventually hit the browser's limit on active audio connections and use more memory over time.

#### #27. "Silent" audio clips still play very faintly, and the volume meter wastes memory
- **What's wrong:** The audio player refuses to lower a clip's volume all the way to zero (it keeps a tiny minimum floor of `0.001`). The volume meter also creates fresh temporary memory on every single update tick.
- **Effect on the app:** Clips turned all the way down to `-60 dB` can still leak faint sound, and the meter adds minor background slowdown.

#### #28. Two keyboard shortcut hints contradict what the keys actually do
- **What's wrong:** Both **Orbit** and **Frame** claim to use `Shift+F` (only Orbit actually does). **Line** claims to use `L`, but pressing `L` fast-forwards the video instead.
- **Effect on the app:** Users following the toolbar shortcut tooltips trigger the wrong action.

#### #29. Pen drawing re-registers keyboard shortcuts on every mouse move and floods Undo
- **What's wrong:** While drawing or editing a path, the app tears down and re-adds its keyboard listener on every tiny mouse move. Dragging a single corner point also creates a separate Undo step for every pixel moved. Cancelling a drag doesn't clean up cleanly either.
- **Effect on the app:** Drawing feels heavier than it needs to, and pressing Undo after dragging one corner point forces you to press Undo dozens of times.

#### #30. Heavy blurs slightly brighten the picture
- **What's wrong:** The numbers used to blend pixels in the blur formula add up to `1.002` instead of `1.000`. When the blur runs several passes at large radii, that tiny extra brightness multiplies.
- **Effect on the app:** Very strong blurs subtly wash out or brighten highlights by about 1%.

#### #31. "Fade out" blur edges stop working at medium and large blur sizes
- **What's wrong:** When a blur gets larger than `12px`, the fast shrinking step it uses always smears the outer edge pixels instead of fading them out smoothly.
- **Effect on the app:** Switching blur edge handling to **Fade out** still shows smeared solid edges on medium and heavy blurs.

#### #32. Clearing a layer's shadow or glow color can trigger console warnings
- **What's wrong:** Layer effects don't use the same color-safety check already built for background shaders.
- **Effect on the app:** Emptying or typing an incomplete color code in a layer's shadow, glow, fill, or trail box logs invalid-color warnings in the browser console.

#### #33. The Color Grade "Actions" menu can turn grading off, but not back on
- **What's wrong:** The menu item always says **Turn grade off** and always disables grading — it never flips to **Turn grade on** once disabled.
- **Effect on the app:** After turning grading off from that menu, you have to know the hidden backslash hotkey (`\`) or find another toggle to turn it back on.

#### #34. Saved custom easing curves disappear when you close the dialog
- **What's wrong:** Custom motion curves you save with **+ Save** are kept only inside the popup window's temporary memory.
- **Effect on the app:** The moment you close the Easing window, all the custom curves you saved are gone.

#### #47. Color wheels don't work well on touchscreens or pens, and aren't screen-reader friendly
- **What's wrong:** Dragging the color wheels only responds when the mouse reports a traditional left button held down, skips proper drag-end cleanup, and lacks accessible labels.
- **Effect on the app:** Dragging color wheels can drop or get stuck on touchscreens, tablets, or trackpads, and screen-reader users can't tell what the controls are.

#### #48. The Colors curve tab shows the wrong labels on two modes
- **What's wrong:** The top and bottom labels on the **Colors** curve graph always say **2x** and **Grey** (which only make sense for saturation).
- **Effect on the app:** When adjusting **Shift one color** (hue rotation) or **Brighten one color** (brightness), the labels are misleading.

---

## Nice to Have (7)

#### #35. Video export repeats the same encoding code twice
- **What's wrong:** The MP4 and WebM export options copy and paste the exact same 45-line frame-by-frame loop.
- **Effect on the app:** No direct bug by itself, but every export fix has to be done twice, making future mistakes more likely.

#### #36. Static layers get deeply copied on every single frame
- **What's wrong:** Even layers with zero animations get completely duplicated in memory on every frame tick.
- **Effect on the app:** Extra behind-the-scenes CPU and memory work that can reduce smoothness on large, mostly static projects.

#### #37. Four animation types have no controls to adjust them
- **What's wrong:** You can add **Follow path**, **Mask sweep**, **Morph into**, and **Text style** blocks, but the sidebar shows no sliders or boxes to customize how they move or look.
- **Effect on the app:** Users can add these animations, but can't tweak their shape, size, or strength.

#### #38. Editing a number inside an animation block unselects other selected blocks
- **What's wrong:** Clicking any input inside an animation card also counts as clicking the card itself, which collapses a multi-selection down to just that one block.
- **Effect on the app:** Minor annoyance when trying to work with more than one animation block selected at a time.

#### #39. The backup video exporter doesn't stop its capture stream when finished
- **What's wrong:** On browsers that fall back to the older recording method, the temporary video stream created from the canvas isn't formally closed when export finishes or fails.
- **Effect on the app:** Minor lingering memory usage after repeated fallback exports.

#### #40. Sound clips can start playing after you've already hit Pause
- **What's wrong:** If a sound file is still loading when playback passes over it, it plays the moment it finishes loading — even if you already clicked Pause in the meantime.
- **Effect on the app:** Occasional stray sound effect pops out after you've stopped playback.

#### #41. Added audio tracks only play while you're inside the Audio screen
- **What's wrong:** The audio clip playback runner only exists while the **Audio** workspace is open on screen.
- **Effect on the app:** When you go back to **Canvas** or **Video** mode and press Play to preview your project, it plays completely silently without your added music or sound effects.

---

## Biggest Priorities at a Glance

If you want the quickest visible improvement for users, tackle these first:
1. **Broken everyday actions:** Spacebar in Audio/Video (`#1`), shot split/duplicate linking (`#2`, `#6`), audio clips at 0s / stuck effects / lost work (`#3`, `#4`, `#5`), hidden/unwired animation controls (`#14`, `#15`, `#42`, `#43`, `#44`, `#46`).
2. **Visual mistakes you can see right away:** Vanishing backgrounds in New engine (`#7`), clipped blur+warp (`#9`), square polygons (`#10`), misaligned drawing on vertical/square videos (`#13`), curve/handle drift (`#16`, `#17`, `#45`), Looks not clearing (`#19`), stretched Vectorscope (`#20`).
3. **Export safety & honesty:** Broken audio tracks in exported MP4s (`#8`), and either hooking up or hiding the inactive Color Grading controls (`#18`).
