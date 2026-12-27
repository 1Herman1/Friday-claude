import sqlite3
import unittest
from unittest.mock import Mock
from sales import snapshot, checkpoint, pages, reader, setup, cards


def comment(i, deal=20):
    return {"ID": str(i), "ENTITY_TYPE": "deal", "ENTITY_ID": deal, "CREATED": "2025-02-01",
            "AUTHOR_ID": 1, "COMMENT": "one"}


class History(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        setup(self.db,"example.org")

    def test_paged(self):
        call = Mock(side_effect=[{"result": [comment(i) for i in range(1,51)],
                                  "total":51,"next":50},{"result":[comment(51)],"total":51}])
        row = {"id":20,"updatedTime":"v1"}
        checkpoint(self.db,call,row)
        checkpoint(self.db,call,row)
        self.assertEqual(call.call_count,2)
        self.assertEqual(call.call_args.args[1]["start"],50)
        self.assertEqual(self.db.execute("select count(*) from discussion").fetchone()[0],51)
        call = Mock(return_value={"result":[comment(1,999)]})
        with self.assertRaises(ValueError):
            checkpoint(self.db,call,row,True)
        self.assertEqual(self.db.execute("select count(*) from discussion").fetchone()[0],51)
        with self.assertRaises(ValueError):
            setup(self.db,"other.org")

    def test_short(self):
        with self.assertRaises(ValueError):
            list(pages(Mock(return_value={"total":1,"result":[]}),"example",{}))
        with self.assertRaises(ValueError):
            list(cards(Mock(return_value={"result":{"items":[{"id":23,"export":"N"}]}}),3,{23}))
        with self.assertRaises(ValueError):
            reader("http://x.test/rest/1/notasecret/")

    def test_relations(self):
        def fake(name, params):
            if name=="crm.category.list":
                return {"result":{"categories":[{"name":"p","id":3},{"name":"w","id":1}]}}
            if name=="crm.status.list":
                return {"result":[{"STATUS_ID":"C3:NEW","NAME":"first"}]}
            if name=="crm.timeline.comment.list":
                return {"result":[]}
            if params["entityTypeId"]==3:
                return {"result":{"items":[{"id":8,"name":"A","export":"Y","fm":[
                    {"typeId":"PHONE","value":"1"},{"typeId":"PHONE","value":"2"}]}]}}
            if params["entityTypeId"]==4:
                return {"result":{"items":[]}}
            c=params["filter"]["=categoryId"]
            return {"result":{"items":[{"id":c,"title":"Test","contactIds":[8,9],"contactId":8,
                    "categoryId":c,"stageSemanticId":"P","stageId":"C3:NEW",
                    "updatedTime":"now","comments":"Request"}]}}
        self.assertEqual(snapshot(self.db,"example.org",fake,["p","w"]),(2,1,0))
        self.assertEqual(self.db.execute("select count(*) from members").fetchone()[0],4)
        self.assertEqual(self.db.execute("select phones from address_book").fetchone()[0],'["1", "2"]')
        self.assertEqual(self.db.execute("select count(*) from history_status").fetchone()[0],2)
        self.assertEqual(self.db.execute("select count(*) from sales").fetchone()[0],2)
