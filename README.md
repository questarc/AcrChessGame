# Arc Chess

A complete, dependency-free chess game in vanilla JavaScript, deployed to GitHub Pages.

**Features:** full rules (castling, en passant, promotion, check/checkmate, stalemate, fifty-move, threefold repetition, insufficient material), play vs. computer (4 levels, alpha-beta AI) or two players, drag-and-drop or click-to-move, legal-move hints, SAN move list, captured pieces, undo, board flip, autosave.

## Develop

```sh
npm test      # perft-verified rules engine + AI tests
npm start     # serve at http://localhost:8080
```

## Deploy

Pushing to `main` runs tests and publishes via `.github/workflows/pages.yml`. Set **Settings → Pages → Source: GitHub Actions**.