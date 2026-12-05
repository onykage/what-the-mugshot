# Character images

The game loads `web/<id>.webp`. The id is the character's name in lowercase, with every run of other characters replaced by a hyphen: `mario`, `spider-man`, `the-cat-in-the-hat`.

`originals/` holds the source art as supplied. Two newer sources sit in this folder: `darth-vader.png` and `courage-the-cowardly-dog.jpg`.

## Cutouts

Every portrait in `web/` is a transparent cutout, cropped to the character, so they all stand on the lineup wall with no background. Any aspect ratio works.

- **Already transparent:** convert it and you're done.

  ```sh
  convert "<source>[0]" -trim +repage -resize '1200x1200>' -strip -quality 85 web/<id>.webp
  ```

- **Has a background:** the current cutouts were made with [rembg](https://github.com/danielgatis/rembg). Its `isnet-anime` model suits cartoon art, and `isnet-general-use` suits realistic art like Batman and Jack Skellington. Remove the background first, then run the `convert` command above on the result.

  ```sh
  rembg i -m isnet-anime <source> cutout.png
  ```

After replacing a portrait, increase `PORTRAIT_VERSION` in `app.js` so browsers don't keep showing the cached copy.

If an image is missing, the game shows the character's initials instead.

The letterboxed `*.jpg` files in this folder come from an earlier version and are no longer used.
