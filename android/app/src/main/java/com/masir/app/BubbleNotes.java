package com.masir.app;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

/** Local handoff between the overlay service and the WebView's IndexedDB. */
final class BubbleNotes {
    private static File dir(Context c) {
        File d=new File(c.getFilesDir(),"bubble-notes"); d.mkdirs(); return d;
    }
    private static File file(Context c,String name){return new File(dir(c),name);}
    private static boolean valid(String id){return id!=null && id.matches("[a-zA-Z0-9_-]{1,100}");}
    private static JSONObject read(File f) {
        try {
            AtomicFile a=new AtomicFile(f);
            try(InputStream in=a.openRead(); ByteArrayOutputStream out=new ByteArrayOutputStream()){
                byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);
                return new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
            }
        } catch(Exception e){return new JSONObject();}
    }
    private static void write(File f,JSONObject value) throws Exception {
        AtomicFile a=new AtomicFile(f);FileOutputStream out=null;
        try {out=a.startWrite();out.write(value.toString().getBytes(StandardCharsets.UTF_8));a.finishWrite(out);}
        catch(Exception e){if(out!=null)a.failWrite(out);throw e;}
    }
    private static JSONObject queue(Context c){return read(file(c,"pending.json"));}
    private static JSONArray entries(JSONObject q){JSONArray a=q.optJSONArray("entries");return a==null?new JSONArray():a;}
    private static boolean pendingId(JSONObject q,String id){
        JSONArray a=entries(q);for(int i=0;i<a.length();i++){JSONObject n=a.optJSONObject(i);if(n!=null && id.equals(n.optString("id")))return true;}return false;
    }
    static synchronized void sync(Context c,JSONArray notes,JSONArray ids,JSONArray books) throws Exception {
        JSONObject q=queue(c);
        java.util.HashSet<String> keep=new java.util.HashSet<>();
        for(int i=0;i<ids.length();i++)keep.add(ids.optString(i));
        for(int i=0;i<notes.length();i++){
            JSONObject n=notes.optJSONObject(i);if(n==null)continue;String id=n.optString("id");
            if(valid(id)&&!pendingId(q,id))write(file(c,"note-"+id+".json"),n);
        }
        File[] files=dir(c).listFiles((d,n)->n.startsWith("note-")&&n.endsWith(".json"));
        if(files!=null)for(File f:files){
            String id=f.getName().substring(5,f.getName().length()-5);
            if(!keep.contains(id)&&!pendingId(q,id))new AtomicFile(f).delete();
        }
        write(file(c,"books.json"),new JSONObject().put("books",books));
    }
    static synchronized JSONObject state(Context c){
        JSONObject result=new JSONObject();JSONArray list=new JSONArray();
        File[] files=dir(c).listFiles((d,n)->n.startsWith("note-")&&n.endsWith(".json"));
        if(files!=null)for(File f:files){
            JSONObject n=read(f);
            try {list.put(new JSONObject().put("id",n.optString("id")).put("title",n.optString("title"))
                .put("notebookId",n.optString("notebookId","")).put("updatedAt",n.optLong("updatedAt")));}catch(Exception ignored){}
        }
        try {result.put("notes",list);result.put("books",read(file(c,"books.json")).optJSONArray("books")==null?new JSONArray():read(file(c,"books.json")).optJSONArray("books"));}catch(Exception ignored){}
        return result;
    }
    static synchronized JSONObject note(Context c,String id){return valid(id)?read(file(c,"note-"+id+".json")):new JSONObject();}
    static synchronized JSONObject save(Context c,JSONObject draft) throws Exception {
        String id=draft.optString("id","");if(id.isEmpty())id="q-"+UUID.randomUUID();
        if(!valid(id))throw new IllegalArgumentException("Invalid note id");
        JSONObject old=note(c,id);
        long ts=Math.max(System.currentTimeMillis(),old.optLong("updatedAt")+1);
        JSONObject op=new JSONObject().put("opId",UUID.randomUUID().toString()).put("id",id)
            .put("title",draft.optString("title")).put("html",draft.optString("html"))
            .put("notebookId",draft.optString("notebookId","")).put("baseUpdatedAt",old.optLong("updatedAt"))
            .put("ts",ts);
        JSONObject q=queue(c);JSONArray a=entries(q);a.put(op);q.put("entries",a);
        write(file(c,"pending.json"),q);
        JSONObject n=new JSONObject(old.toString());
        n.put("id",id);n.put("title",op.optString("title"));n.put("html",op.optString("html"));
        n.put("notebookId",op.optString("notebookId"));n.put("updatedAt",ts);
        write(file(c,"note-"+id+".json"),n);
        return n;
    }
    static synchronized JSONArray pending(Context c){return entries(queue(c));}
    static synchronized void ack(Context c,JSONArray ids) throws Exception {
        java.util.HashSet<String> done=new java.util.HashSet<>();
        for(int i=0;i<ids.length();i++)done.add(ids.optString(i));
        JSONArray old=pending(c),next=new JSONArray();
        for(int i=0;i<old.length();i++){JSONObject o=old.optJSONObject(i);if(o!=null&&!done.contains(o.optString("opId")))next.put(o);}
        write(file(c,"pending.json"),new JSONObject().put("entries",next));
    }
}
