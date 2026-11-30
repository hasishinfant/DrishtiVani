"""Download official PaddleOCR detection & language-specific recognition weights from Hugging Face Hub."""

from __future__ import annotations

import os
from pathlib import Path
from huggingface_hub import snapshot_download

DET_MODEL_REPO = "PaddlePaddle/PP-OCRv5_mobile_det"

REC_MODEL_REPOS: dict[str, str] = {
    "en-IN": "PaddlePaddle/en_PP-OCRv5_mobile_rec",
    "hi-IN": "PaddlePaddle/devanagari_PP-OCRv5_mobile_rec",
    "ta-IN": "PaddlePaddle/ta_PP-OCRv5_mobile_rec",
    "kn-IN": "PaddlePaddle/ka_PP-OCRv3_mobile_rec",
}

DEFAULT_MODELS_ROOT = Path(
    os.environ.get("DRISHTIVANI_OCR_MODELS_DIR", Path(__file__).resolve().parent / "models")
)


def model_local_dir(repo_id: str, models_root: Path = DEFAULT_MODELS_ROOT) -> Path:
    short_name = repo_id.split("/", 1)[-1]
    return models_root / short_name


def download_all_models(models_root: Path = DEFAULT_MODELS_ROOT) -> dict[str, Path]:
    models_root.mkdir(parents=True, exist_ok=True)
    repos = [DET_MODEL_REPO, *REC_MODEL_REPOS.values()]
    paths: dict[str, Path] = {}
    for repo_id in repos:
        target_dir = model_local_dir(repo_id, models_root)
        print(f"Downloading {repo_id} -> {target_dir} ...")
        snapshot_download(
            repo_id=repo_id,
            local_dir=str(target_dir),
        )
        paths[repo_id] = target_dir
    print("All PaddleOCR Hugging Face models downloaded successfully.")
    return paths


if __name__ == "__main__":
    download_all_models()
