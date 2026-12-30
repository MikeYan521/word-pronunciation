"""Custom wordbook creation and editing compatibility tests."""

import unittest

from app import library
from tests.base import TempDataTestCase


class TestCustomWordbook(TempDataTestCase):
    def test_creates_single_chapter_book_preserving_first_spelling(self):
        result = library.create_custom_wordbook(
            " My Listening List ",
            "  Unit 1 words  ",
            ["Apple", "banana", "apple", "orange", "don't", "bad token", "x"],
        )
        book = result["textbook"]
        self.assertTrue(result["created"])
        self.assertTrue(book["is_custom"])
        self.assertEqual(book["title"], "My Listening List")
        self.assertEqual(book["description"], "Unit 1 words")
        self.assertEqual(len(book["chapters"]), 1)
        chapter = library.get_chapter(book["chapters"][0]["id"])
        self.assertEqual(chapter["title"], "全部单词")
        self.assertEqual([word["display"] for word in chapter["words"]], ["Apple", "banana", "orange", "don't"])
        self.assertEqual([word["chapter_ordinal"] for word in chapter["words"]], [1, 2, 3, 4])

        # The created words use the normal listening/progress functions.
        first = chapter["words"][0]
        library.update_word(first["id"], favorite=True, mastered=True)
        stats = library.stats(book["id"])
        self.assertEqual(stats["words"]["total"], 4)
        self.assertEqual(stats["words"]["mastered"], 1)
        self.assertEqual(stats["words"]["favorite"], 1)

        library.remove_chapter_word(chapter["id"], chapter["words"][1]["id"])
        remaining = library.get_chapter(chapter["id"])["words"]
        self.assertEqual([word["display"] for word in remaining], ["Apple", "orange", "don't"])
        self.assertEqual([word["chapter_ordinal"] for word in remaining], [1, 2, 3])

    def test_validation_does_not_create_empty_book(self):
        with self.assertRaisesRegex(ValueError, "名称"):
            library.create_custom_wordbook("", "", ["apple"])
        with self.assertRaisesRegex(ValueError, "至少需要"):
            library.create_custom_wordbook("Book", "", ["123", "中文", "x"])
        self.assertEqual(library.list_textbooks(), [])


if __name__ == "__main__":
    unittest.main()
