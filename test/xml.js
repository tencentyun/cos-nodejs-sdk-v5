var assert = require('assert');
var http = require('http');
var COS = require('../index');
var XMLBuilder = require('../sdk/fast-xml-parser').XMLBuilder;

describe('COS XML', function () {
  it('preserves object keys, string values and literal references', function () {
    var xml =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<ListBucketResult xmlns="http://cos.myqcloud.com/doc/">' +
      '<Contents><Key> 订单 &#x26; &#38; &amp;#38; &copy; </Key><Size>001</Size></Contents></ListBucketResult>';
    assert.deepStrictEqual(COS.util.xml2json(new Uint8Array(Buffer.from(xml))), {
      ListBucketResult: { Contents: { Key: ' 订单 & & &#38; &copy; ', Size: '001' } },
    });
  });

  it('escapes delete request keys as text and decodes them once', function () {
    var key = 'a&b/<c>-->/]]>/&amp;.txt';
    var xml = COS.util.json2xml({ Delete: { Object: [{ Key: key }], Quiet: false } });
    assert.strictEqual(
      xml,
      '<Delete><Object><Key>a&amp;b/&lt;c&gt;--&gt;/]]&gt;/&amp;amp;.txt</Key></Object><Quiet>false</Quiet></Delete>'
    );
    assert.strictEqual(COS.util.xml2json(xml).Delete.Object.Key, key);
  });

  it('allows a full batch of escaped keys without exhausting the custom entity limit', function () {
    var item = '<Deleted><Key>a&amp;b&#38;c</Key></Deleted>';
    var deleted = COS.util.xml2json('<DeleteResult>' + item.repeat(1000) + '</DeleteResult>').DeleteResult.Deleted;
    assert.strictEqual(deleted.length, 1000);
    assert.strictEqual(deleted[999].Key, 'a&b&c');
  });

  it('returns a document entity limit error through the request callback', function (done) {
    var xml = '<!DOCTYPE Key [<!ENTITY label "file">]><Key>' + '&label;'.repeat(1001) + '</Key>';
    var server = http.createServer(function (req, res) {
      res.end(xml);
    });
    server.on('error', done);
    server.listen(0, '127.0.0.1', function () {
      var cos = new COS({
        SecretId: 'test',
        SecretKey: 'test',
        Domain: 'http://127.0.0.1:' + server.address().port,
      });
      cos.on('before-send', function (options) {
        options.proxy = null;
      });
      cos.getBucket({ Bucket: 'example-1250000000', Region: 'ap-guangzhou' }, function (err) {
        server.close();
        assert.ok(err && /entity expansion count limit/i.test(err.message));
        done();
      });
    });
  });

  // COS uses ordinary text nodes. Exercise the bundled builder's opt-in modes separately.
  [false, true].forEach(function (preserveOrder) {
    it('keeps comment and CDATA delimiters inside their nodes (preserveOrder=' + preserveOrder + ')', function () {
      var builder = new XMLBuilder({ commentPropName: '#comment', cdataPropName: '#cdata', preserveOrder });
      var input = preserveOrder
        ? [{ Key: [{ '#comment': [{ '#text': 'a-->b' }] }, { '#cdata': [{ '#text': 'c]]>d' }] }] }]
        : { Key: { '#comment': 'a-->b', '#cdata': 'c]]>d' } };
      var xml = builder.build(input);
      assert.strictEqual(xml, '<Key><!--a- ->b--><![CDATA[c]]]]><![CDATA[>d]]></Key>');
      assert.strictEqual(COS.util.xml2json(xml).Key, 'c]]>d');
    });
  });
});
