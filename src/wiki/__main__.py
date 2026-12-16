"""Permite executar ``python -m src.wiki --lint | --index | --query ...`` sem warnings."""

from src.wiki.store import main

if __name__ == "__main__":
    main()
